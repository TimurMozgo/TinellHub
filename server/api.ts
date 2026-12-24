import type { Sql, TransactionSql } from 'postgres';
import type { TelegramUser } from '@/lib/telegram';
import { ApiError } from '@/services/db';
import { buildView, findInviter } from '@/services/ledger';
import { makeOfferRow, OFFER_IN_USE, validateOffer, type OfferForm } from '@/services/offerForm';
import { checkPayout } from '@/services/payout';
import { profileFrom } from '@/services/profile';
import { bookingAlerts } from '@/services/survey';
import { bookingsView, payoutsView, promotersView, summaryView, tagsView } from '@/services/views';
import type { Payout, User } from '@/types';
import { readSessionToken, sha256, signSession, verifyInitData } from './auth';
import { completeBooking, money } from './bookings';
import { HttpError, sessionError } from './errors';
import { compute, loadDb, toBooking, toOfferRow, toPayout, toTag, toUser } from './load';

export interface Env {
  botToken: string;
  /** Telegram ID администраторов из секрета, дополнительно к таблице admins */
  adminIds: number[];
}
interface Ctx {
  sql: Sql;
  env: Env;
  token: string;
}

/** Аргументы приходят из браузера, поэтому типам из TypeScript здесь верить нельзя */
const str = (v: unknown, max = 200): string => {
  if (typeof v !== 'string' || v.length > max) throw new ApiError('Неверный запрос');
  return v;
};
const uuid = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/.test(v)) throw new ApiError('Неверный запрос');
  return v;
};
const obj = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object') throw new ApiError('Неверный запрос');
  return v as Record<string, unknown>;
};
const reasonOf = (v: unknown, message: string): string => {
  const s = str(v, 500).trim();
  if (s.length < 3) throw new ApiError(message);
  return s;
};

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
/** Случайная строка из 32 знаков алфавита: 256 делится на 32, поэтому все знаки равновероятны */
const random = (n: number): string => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join('');

const promoterOf = async ({ sql, env, token }: Ctx): Promise<User> => {
  const s = await readSessionToken(token, env.botToken);
  if (s.kind !== 'promoter') throw new HttpError(403, 'Нет доступа к этому разделу');
  const [row] = await sql`select * from public.promoters where telegram_id = ${s.telegramId}`;
  if (!row) throw sessionError('Сессия истекла. Войдите снова');
  return toUser(row);
};

const isAdmin = async ({ sql, env }: Ctx, telegramId: number): Promise<boolean> =>
  env.adminIds.includes(telegramId) || (await sql`select 1 from public.admins where telegram_id = ${telegramId}`).length > 0;

/** Список админов сверяем при каждом запросе: убрали человека — доступ пропал сразу */
const requireAdmin = async (ctx: Ctx): Promise<void> => {
  const s = await readSessionToken(ctx.token, ctx.env.botToken);
  if (s.kind !== 'admin' || !(await isAdmin(ctx, s.telegramId))) throw new HttpError(403, 'Нет доступа к этому разделу');
};

const adminUser = (tg: TelegramUser): User => ({
  id: `admin_${tg.id}`,
  kind: 'admin',
  ...profileFrom(tg),
  role: 'promoter',
  totalEarnings: 0,
  referralCode: '',
  telegramId: tg.id,
  createdAt: new Date().toISOString(),
});

const viewOf = async (ctx: Ctx, id: string) => compute(await loadDb(ctx.sql, id), (db) => buildView(db, id));
const dataOf = async (ctx: Ctx, id: string) => (await viewOf(ctx, id)).data;

const updateProfile = async (sql: Sql, tg: TelegramUser) => {
  const p = profileFrom(tg);
  const [row] = await sql`
    update public.promoters set name = ${p.name}, telegram_username = ${p.telegramUsername ?? null}, photo_url = ${p.photoUrl ?? null}
    where telegram_id = ${tg.id} returning id`;
  return row?.id as string | undefined;
};

const saveOffer = async (ctx: Ctx, promoterId: string, offerId: string, savedAt: Date): Promise<void> => {
  const [offer] = await ctx.sql`select code, is_active from public.offers where id = ${offerId}`;
  if (!offer) throw new ApiError('Оффер не найден');
  const saved = await ctx.sql`update public.tags set saved_at = coalesce(saved_at, ${savedAt}) where promoter_id = ${promoterId} and offer_id = ${offerId} returning code`;
  if (saved.length) return;
  if (!offer.is_active) throw new ApiError('Оффер приостановлен');
  // код случайный: по нему нельзя угадать чужую метку
  const code = `${String(offer.code).toLowerCase().slice(0, 40)}_${random(8)}`;
  await ctx.sql`
    insert into public.tags (code, promoter_id, offer_id, saved_at) values (${code}, ${promoterId}, ${offerId}, ${savedAt})
    on conflict (promoter_id, offer_id) do update set saved_at = coalesce(tags.saved_at, excluded.saved_at)`;
};

const setPayout = async (ctx: Ctx, id: unknown, from: Payout['status'][], status: Payout['status'], reason: string | null = null): Promise<Payout> => {
  await requireAdmin(ctx);
  const [p] = await ctx.sql`
    update public.payouts set status = ${status}, reason = ${reason}, updated_at = now() where id = ${uuid(id)} and status in ${ctx.sql(from)} returning *`;
  if (!p) throw new ApiError('Статус этой выплаты уже изменился');
  return toPayout(p);
};

const bookingId = async (sql: Sql | TransactionSql, v: unknown): Promise<string> => {
  const [b] = await sql`select id from public.bookings where id = ${uuid(v)}`;
  if (!b) throw new ApiError('Заявка не найдена');
  return b.id;
};

type Method = (ctx: Ctx, ...args: unknown[]) => Promise<unknown>;

/** Всё, что можно вызвать из хаба. Имена и аргументы те же, что в src/services/localApi.ts */
export const methods: Record<string, Method> = {
  'auth.loginPromoter': async (ctx, initData, inviteRef) => {
    const { sql, env } = ctx;
    const tg = await verifyInitData(initData, env.botToken);
    let id = await updateProfile(sql, tg);
    if (!id) {
      const inviter = typeof inviteRef === 'string' && inviteRef ? compute(await loadDb(sql), (db) => findInviter(db, inviteRef)) : undefined;
      const p = profileFrom(tg);
      await sql`
        insert into public.promoters (telegram_id, name, telegram_username, photo_url, referral_code, mentor_id)
        values (${tg.id}, ${p.name}, ${p.telegramUsername ?? null}, ${p.photoUrl ?? null}, ${`TH${random(8).toUpperCase()}`}, ${inviter?.id ?? null})
        on conflict (telegram_id) do nothing`;
      id = (await sql`select id from public.promoters where telegram_id = ${tg.id}`)[0].id as string;
    }
    return { token: await signSession({ kind: 'promoter', telegramId: tg.id }, env.botToken), user: (await viewOf(ctx, id)).user };
  },
  'auth.loginAdmin': async (ctx, initData) => {
    const { env } = ctx;
    const tg = await verifyInitData(initData, env.botToken);
    if (!(await isAdmin(ctx, tg.id))) throw new HttpError(403, `Ваш Telegram ID ${tg.id}, прав админа нет`);
    return { token: await signSession({ kind: 'admin', telegramId: tg.id }, env.botToken), user: adminUser(tg) };
  },
  /** Только для кнопки на стартовом экране. Сами права проверяет requireAdmin в каждом методе админки */
  'auth.isAdmin': async (ctx, initData) => isAdmin(ctx, (await verifyInitData(initData, ctx.env.botToken)).id),
  'auth.inviter': async ({ sql, env }, initData, ref) => {
    await verifyInitData(initData, env.botToken);
    const code = str(ref, 40);
    return compute(await loadDb(sql), (db) => findInviter(db, code))?.name ?? null;
  },
  'auth.me': async (ctx, initData) => {
    const tg = await verifyInitData(initData, ctx.env.botToken);
    const s = await readSessionToken(ctx.token, ctx.env.botToken);
    // на этом устройстве открыли хаб из другого аккаунта Telegram
    if (s.telegramId !== tg.id) return null;
    if (s.kind === 'admin') return (await isAdmin(ctx, tg.id)) ? adminUser(tg) : null;
    const id = await updateProfile(ctx.sql, tg);
    return id ? (await viewOf(ctx, id)).user : null;
  },

  'offers.list': async (ctx) => {
    await readSessionToken(ctx.token, ctx.env.botToken);
    return (await ctx.sql`select * from public.offers order by created_at desc`).map(toOfferRow);
  },

  'me.load': async (ctx) => viewOf(ctx, (await promoterOf(ctx)).id),
  'me.updateSettings': async (ctx, patch) => {
    const { id } = await promoterOf(ctx);
    const clean = Object.fromEntries(Object.entries(obj(patch)).filter(([k, v]) => ['notifications', 'haptics'].includes(k) && typeof v === 'boolean')) as Record<string, boolean>;
    await ctx.sql`update public.promoters set settings = settings || ${ctx.sql.json(clean)} where id = ${id}`;
    return dataOf(ctx, id);
  },
  'me.markAlertsSeen': async (ctx) => {
    const { id } = await promoterOf(ctx);
    const seen = compute(await loadDb(ctx.sql, id), (db) => bookingAlerts(db.bookings));
    await ctx.sql`update public.promoters set seen_alerts = ${seen} where id = ${id}`;
    return dataOf(ctx, id);
  },
  'me.markTourDone': async (ctx) => {
    const { id } = await promoterOf(ctx);
    await ctx.sql`update public.promoters set tour_done = true where id = ${id}`;
    return dataOf(ctx, id);
  },
  'me.requestPayout': async (ctx, request) => {
    const { id } = await promoterOf(ctx);
    const r = obj(request);
    const amount = money(r.amount, 'Сумма');
    const method = r.method === 'iban' ? 'iban' : 'card';
    const raw = str(r.requisites, 60);
    await ctx.sql.begin(async (tx) => {
      // две заявки подряд считаются по очереди: вывести один остаток дважды нельзя
      await tx`select id from public.promoters where id = ${id} for update`;
      const p = compute(await loadDb(tx, id), (db) => checkPayout({ amount, method, requisites: raw }, buildView(db, id).data));
      await tx`insert into public.payouts (promoter_id, amount, method, requisites) values (${id}, ${p.amount}, ${method}, ${p.requisites})`;
    });
    return dataOf(ctx, id);
  },

  'folder.save': async (ctx, offerId) => {
    const { id } = await promoterOf(ctx);
    await saveOffer(ctx, id, str(offerId), new Date());
    return dataOf(ctx, id);
  },
  'folder.remove': async (ctx, offerId) => {
    const { id } = await promoterOf(ctx);
    await ctx.sql`update public.tags set saved_at = null where promoter_id = ${id} and offer_id = ${str(offerId)}`;
    return dataOf(ctx, id);
  },
  'folder.restore': async (ctx, saved) => {
    const { id } = await promoterOf(ctx);
    const s = obj(saved);
    const at = new Date(str(s.savedAt));
    await saveOffer(ctx, id, str(s.offerId), at.getTime() < Date.now() ? at : new Date());
    return dataOf(ctx, id);
  },

  'bookings.mine': async (ctx) => {
    const { id, name } = await promoterOf(ctx);
    return (await ctx.sql`select * from public.bookings where promoter_id = ${id} order by created_at desc`).map((b) => ({ ...toBooking(b), promoterName: name }));
  },
  'bookings.confirmPrepayment': async (ctx, id) => {
    await requireAdmin(ctx);
    const [b] = await ctx.sql`update public.bookings set status = 'in_work', confirmed_at = now() where id = ${uuid(id)} and status = 'waiting' returning *`;
    if (!b) throw new ApiError('Предоплата по этой заявке уже подтверждена');
    return toBooking(b);
  },
  'bookings.complete': async (ctx, id, finalAmount) => {
    await requireAdmin(ctx);
    const sum = money(finalAmount, 'Итоговая сумма');
    return ctx.sql.begin(async (tx) => {
      const [b] = await tx`select status from public.bookings where id = ${await bookingId(tx, id)} for update`;
      if (b.status === 'waiting') throw new ApiError('Сначала подтвердите предоплату');
      return toBooking(await completeBooking(tx, uuid(id), sum));
    });
  },

  'admin.summary': async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), summaryView);
  },
  'admin.bookings': async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), bookingsView);
  },
  'admin.markReviewed': async (ctx, id) => {
    await requireAdmin(ctx);
    await ctx.sql`update public.bookings set reviewed_at = now() where id = ${await bookingId(ctx.sql, id)}`;
  },
  'admin.payouts': async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), payoutsView);
  },
  'admin.takePayout': (ctx, id) => setPayout(ctx, id, ['requested'], 'processing'),
  'admin.markPaid': (ctx, id) => setPayout(ctx, id, ['processing'], 'paid'),
  'admin.rejectPayout': (ctx, id, reason) => setPayout(ctx, id, ['requested', 'processing'], 'rejected', reasonOf(reason, 'Напишите причину отказа')),
  'admin.tags': async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), tagsView);
  },
  'admin.updateTag': async (ctx, code, patch) => {
    await requireAdmin(ctx);
    const p = obj(patch);
    const status = str(p.status);
    const frozen = p.frozen === true;
    if (!['active', 'paused', 'blocked'].includes(status)) throw new ApiError('Неверный запрос');
    const reason = status !== 'active' || frozen ? reasonOf(p.reason, 'Напишите причину, её увидит промоутер') : str(p.reason ?? '', 500).trim() || null;
    const [t] = await ctx.sql`update public.tags set status = ${status}, frozen = ${frozen}, reason = ${reason}, updated_at = now() where code = ${str(code)} returning *`;
    if (!t) throw new ApiError('Метка не найдена');
    return toTag(t);
  },
  'admin.warnTag': async (ctx, code, reason) => {
    await requireAdmin(ctx);
    const [t] = await ctx.sql`
      update public.tags set warnings = warnings + 1, reason = ${reasonOf(reason, 'Напишите причину, её увидит промоутер')}, updated_at = now() where code = ${str(code)} returning *`;
    if (!t) throw new ApiError('Метка не найдена');
    return toTag(t);
  },
  'admin.saveOffer': async (ctx, input, id) => {
    await requireAdmin(ctx);
    const f = obj(input);
    const form: OfferForm = {
      title: str(f.title, 60),
      category: str(f.category ?? '', 60),
      description: str(f.description, 400),
      priceUah: str(f.priceUah, 20),
      commissionPercent: str(f.commissionPercent, 20),
      link: str(f.link, 300),
      imageUrl: str(f.imageUrl, 600_000),
    };
    const bad = Object.values(validateOffer(form)).find(Boolean);
    if (bad) throw new ApiError(bad);
    // JSON.stringify превращает undefined в null, поэтому «нового оффера» два вида
    if (id === undefined || id === null) {
      const o = makeOfferRow(form, []);
      const code = `p${random(5)}`.toUpperCase();
      const [row] = await ctx.sql`
        insert into public.offers (id, title, category, description, terms, price_uah, commission_percent, image_url, link, code, geo, hold_days, payout_type)
        values (${o.id}, ${o.title}, ${o.category}, ${o.description!}, ${o.terms!}, ${o.priceUah}, ${o.commissionPercent!}, ${o.imageUrl!}, ${o.link!}, ${code}, ${o.geo!}, ${o.holdDays!}, ${o.payoutType!})
        returning *`;
      return toOfferRow(row);
    }
    const [prev] = await ctx.sql`select * from public.offers where id = ${str(id)}`;
    if (!prev) throw new ApiError('Оффер не найден');
    const o = makeOfferRow(form, [], toOfferRow(prev));
    const [row] = await ctx.sql`
      update public.offers set title = ${o.title}, category = ${o.category}, description = ${o.description!}, price_uah = ${o.priceUah}, commission_percent = ${o.commissionPercent!},
        link = ${o.link!}, image_url = ${o.imageUrl!}, updated_at = now() where id = ${prev.id} returning *`;
    return toOfferRow(row);
  },
  'admin.setOfferActive': async (ctx, id, isActive) => {
    await requireAdmin(ctx);
    await ctx.sql`update public.offers set is_active = ${isActive === true}, updated_at = now() where id = ${str(id)}`;
  },
  /** Насовсем удаляется только оффер без заявок: на них держатся комиссии, ранги и выплаты */
  'admin.deleteOffer': async (ctx, id) => {
    await requireAdmin(ctx);
    await ctx.sql.begin(async (tx) => {
      // блокировка не даёт новой заявке появиться между проверкой и удалением
      const [offer] = await tx`select id from public.offers where id = ${str(id)} for update`;
      if (!offer) throw new ApiError('Оффер не найден');
      const [used] = await tx`select 1 from public.bookings where offer_id = ${offer.id} limit 1`;
      if (used) throw new HttpError(409, OFFER_IN_USE);
      await tx`delete from public.events where offer_id = ${offer.id}`;
      await tx`delete from public.tags where offer_id = ${offer.id}`;
      await tx`delete from public.offers where id = ${offer.id}`;
    });
  },
  'admin.issueOfferKey': async (ctx, offerId) => {
    await requireAdmin(ctx);
    const [offer] = await ctx.sql`select id from public.offers where id = ${str(offerId)}`;
    if (!offer) throw new ApiError('Оффер не найден');
    const key = `thp_${random(40)}`;
    const hash = await sha256(key);
    await ctx.sql`insert into public.offer_keys (offer_id, key_hash) values (${offer.id}, ${hash}) on conflict (offer_id) do update set key_hash = excluded.key_hash, created_at = now()`;
    return key;
  },
  'admin.promoters': async (ctx) => {
    await requireAdmin(ctx);
    return compute(await loadDb(ctx.sql), promotersView);
  },
  'admin.promoter': async (ctx, id) => {
    await requireAdmin(ctx);
    const [p] = await ctx.sql`select id from public.promoters where id = ${uuid(id)}`;
    if (!p) throw new ApiError('Промоутер не найден');
    return viewOf(ctx, p.id);
  },
};
