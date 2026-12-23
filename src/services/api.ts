import { PAYOUT_RULES, type OfferEdit, type OfferRow } from '@/data/config';
import { allOffers, baseOffer, getOffer } from '@/data/offers';
import { roleIndex } from '@/data/ranks';
import { randomToken } from '@/lib/crypto';
import { uid } from '@/lib/random';
import { normalizeCard, normalizeIban, validateCard, validateIban } from '@/lib/validation';
import type { AccountKind, AppData, Booking, Offer, Payout, PayoutMethod, SavedOffer, Tag, TagStatus, User, UserData, UserSettings } from '@/types';
import { completeBooking } from './bookings';
import { ApiError, delay, invalidateDb, readDb, readSession, replaceDb, writeDb, writeDbStrict, writeSession, type DbSchema } from './db';
import { allSales, buildView, networkTransactions, promotersOf, replayOf, splitForBooking, type BookingSplit } from './ledger';
import { buildDemoDb, emptyUserData, makeSavedOffer } from './seed';
import { simulateActivity } from './simulation';
import { diffFromBase, editFromForm, makeOfferRow, validateOffer, type OfferForm } from './offerForm';
import { bookingAlerts, needsReview } from './survey';
import { issueTag, tagCounters, tagOf, type TagCounters } from './tags';

/**
 * Сервисный слой с контрактом REST API.
 * Каждый метод соответствует эндпоинту (указан в комментарии) и может быть заменён на fetch без изменений в UI.
 * Права проверяются здесь, а не в экранах. На реальном сервере те же проверки делает бэкенд.
 */

/** Свежая база: другая вкладка могла её изменить */
const fresh = (): DbSchema => {
  invalidateDb();
  return readDb();
};

/** База прошлой версии: выдаём метки уже сохранённым офферам и убираем кабинеты партнёров, их в хабе больше нет */
export const migrateDb = (db: DbSchema): void => {
  Object.entries(db.users).forEach(([id, u]) => {
    if ((u.kind as string) === 'partner') delete db.users[id];
  });
  promotersOf(db).forEach((u) =>
    db.data[u.id]?.savedOffers.forEach((s) => {
      const offer = getOffer(s.offerId);
      if (offer) issueTag(db, u.id, offer);
    }),
  );
};

/** Демо-база создаётся при первом запуске */
export const ensureSeed = (): void => {
  if (!Object.keys(readDb().users).length) replaceDb(buildDemoDb());
  else writeDb(migrateDb);
};

const makeReferralCode = (): string => {
  const db = readDb();
  let code = '';
  do {
    code = `TH${Math.floor(Math.random() * 900000 + 100000)}`;
  } while (Object.values(db.users).some((u) => u.referralCode === code));
  return code;
};

const requireUser = (...kinds: AccountKind[]): User => {
  const s = readSession();
  const user = s ? fresh().users[s.userId] : undefined;
  if (!user) throw new ApiError('Сессия истекла. Войдите снова');
  if (!kinds.includes(user.kind)) throw new ApiError('Нет доступа к этому разделу');
  return user;
};

const me = (): { user: User; data: UserData } => {
  const user = requireUser('promoter');
  return { user, data: readDb().data[user.id] };
};

const save = (userId: string, data: UserData): AppData => buildView(writeDb((db) => void (db.data[userId] = data)), userId).data;

const inviterOf = (ref: string): User | undefined => {
  const db = fresh();
  const u = promotersOf(db).find((x) => x.referralCode === ref.toUpperCase());
  if (!u) return undefined;
  const r = replayOf(db);
  // приглашать можно с Консультанта: ссылка Промоутера никого не закрепляет
  return roleIndex(r.roleIn(u.id, r.current)) >= roleIndex('consultant') ? u : undefined;
};

const findBooking = (id: string): Booking => {
  const b = fresh().bookings.find((x) => x.id === id || x.number === id.toUpperCase());
  if (!b) throw new ApiError('Заявка не найдена');
  return b;
};

const putBooking = (b: Booking): Booking => {
  writeDb((db) => {
    db.bookings = db.bookings.map((x) => (x.id === b.id ? b : x));
  });
  return b;
};

const setPayout = (id: string, from: Payout['status'][], patch: Partial<Payout>): Payout => {
  requireUser('admin');
  const p = readDb().payouts.find((x) => x.id === id);
  if (!p) throw new ApiError('Выплата не найдена');
  if (!from.includes(p.status)) throw new ApiError('Статус этой выплаты уже изменился');
  const next = { ...p, ...patch, updatedAt: new Date().toISOString() };
  writeDb((db) => {
    db.payouts = db.payouts.map((x) => (x.id === id ? next : x));
  });
  return next;
};

const setTag = (code: string, patch: (t: Tag) => Partial<Tag>): Tag => {
  requireUser('admin');
  let next: Tag | undefined;
  writeDb((db) => {
    const found = Object.entries(db.tags).find(([, t]) => t.code === code);
    if (!found) throw new ApiError('Метка не найдена');
    const [key, tag] = found;
    next = { ...tag, ...patch(tag), updatedAt: new Date().toISOString() };
    db.tags[key] = next;
  });
  return next!;
};

export interface PromoterRow {
  user: User;
  monthSales: number;
  teamSize: number;
  mentorName?: string;
}

export interface TagRow extends TagCounters {
  tag: Tag;
  userName: string;
  offerTitle: string;
  /** Комиссия промоутера по этой метке за всё время */
  earned: number;
}

export interface TagPatch {
  status: TagStatus;
  frozen: boolean;
  reason: string;
}

export interface AdminSummary {
  salesCount: number;
  turnover: number;
  /** Общая комиссия со всех завершённых продаж и куда он ушёл */
  pool: number;
  sellers: number;
  network: number;
  clients: number;
  platform: number;
  review: number;
  payoutsWaiting: number;
}

export type TelegramLogin = { initData: string; user: { id: number; first_name: string; last_name?: string; username?: string }; inviteRef?: string };

const setEdit = (db: DbSchema, id: string, edit: OfferEdit | undefined): void => {
  if (edit) db.offerEdits[id] = edit;
  else delete db.offerEdits[id];
};

export const api = {
  auth: {
    /**
     * POST /api/auth/telegram — вход промоутера: профиль берётся из Telegram.
     * На бэкенде initData проверяется HMAC-подписью токена бота. Новый пользователь создаётся автоматически;
     * если он пришёл по ссылке-приглашению (startapp=ref_…), он закрепляется за пригласившим.
     */
    async loginPromoter(tg: TelegramLogin): Promise<User> {
      await delay(500);
      if (!tg.initData) throw new ApiError('Нет данных авторизации Telegram');
      let user = Object.values(fresh().users).find((u) => u.telegramId === tg.user.id);
      if (user && user.kind !== 'promoter') throw new ApiError('Этот Telegram привязан к другой роли. Войдите через её вход');
      if (!user) {
        user = {
          id: uid('u_'),
          kind: 'promoter',
          name: [tg.user.first_name, tg.user.last_name].filter(Boolean).join(' '),
          role: 'promoter',
          totalEarnings: 0,
          referralCode: makeReferralCode(),
          mentorId: tg.inviteRef ? inviterOf(tg.inviteRef)?.id : undefined,
          telegramId: tg.user.id,
          telegramUsername: tg.user.username,
          createdAt: new Date().toISOString(),
        };
        const created = user;
        writeDb((db) => {
          db.users[created.id] = created;
          db.data[created.id] = emptyUserData();
        });
      }
      writeSession({ token: randomToken(), userId: user.id, createdAt: new Date().toISOString() });
      return buildView(readDb(), user.id).user;
    },

    /** POST /api/auth/telegram/staff — вход админа: Telegram должен быть заранее привязан к роли */
    async loginAdmin(tg: TelegramLogin): Promise<User> {
      await delay(500);
      const user = Object.values(fresh().users).find((u) => u.telegramId === tg.user.id && u.kind === 'admin');
      if (!user) throw new ApiError('У этого Telegram нет прав администратора');
      writeSession({ token: randomToken(), userId: user.id, createdAt: new Date().toISOString() });
      return user;
    },

    /** Демо-режим вне Telegram: вход готовым тестовым профилем */
    async loginDemo(userId: string, kind: AccountKind): Promise<User> {
      await delay(400);
      const user = fresh().users[userId];
      if (!user || user.kind !== kind) throw new ApiError('Демо-профиль не найден');
      writeSession({ token: randomToken(), userId, createdAt: new Date().toISOString() });
      return kind === 'promoter' ? buildView(readDb(), userId).user : user;
    },

    /** GET /api/invite/:ref — кто пригласил (для стартового экрана) */
    async inviter(ref: string): Promise<string | null> {
      return inviterOf(ref)?.name ?? null;
    },

    /** GET /api/auth/me */
    async me(): Promise<User | null> {
      const s = readSession();
      const user = s ? fresh().users[s.userId] : undefined;
      return user ? (user.kind === 'promoter' ? buildView(readDb(), user.id).user : user) : null;
    },

    /** POST /api/auth/logout */
    async logout(): Promise<void> {
      await delay(200);
      writeSession(null);
    },
  },

  offers: {
    /** GET /api/offers */
    async list(): Promise<Offer[]> {
      await delay(300);
      fresh();
      return allOffers();
    },
  },

  me: {
    /** GET /api/me/data — папка, начисления, команда, ранг, баланс */
    async load(): Promise<{ user: User; data: AppData }> {
      const { user } = me();
      return buildView(readDb(), user.id);
    },

    /** POST /api/me/sync — подтянуть свежую статистику трекера */
    async sync(minHours = 0): Promise<{ user: User; data: AppData; newClicks: number; newBookings: Booking[] }> {
      await delay(minHours > 0 ? 700 : 150);
      const { user, data } = me();
      const { data: next, newClicks, newBookings } = simulateActivity(user, data, readDb().bookings, (id) => tagOf(readDb(), user.id, id), minHours);
      const db = writeDb((d) => {
        d.bookings.push(...newBookings);
        d.data[user.id] = next;
      });
      return { ...buildView(db, user.id), newClicks, newBookings };
    },

    /** PATCH /api/me */
    async updateProfile(patch: { name: string }): Promise<User> {
      await delay(300);
      const { user } = me();
      return buildView(writeDb((db) => void (db.users[user.id] = { ...user, name: patch.name.trim() })), user.id).user;
    },

    /** PATCH /api/me/settings */
    async updateSettings(patch: Partial<UserSettings>): Promise<AppData> {
      const { user, data } = me();
      return save(user.id, { ...data, settings: { ...data.settings, ...patch } });
    },

    /** POST /api/me/alerts/seen — промоутер открыл заявки */
    async markAlertsSeen(): Promise<AppData> {
      const { user, data } = me();
      const mine = readDb().bookings.filter((b) => b.promoterId === user.id);
      return save(user.id, { ...data, seenAlerts: bookingAlerts(mine) });
    },

    /** POST /api/me/tour — обучение пройдено или закрыто */
    async markTourDone(): Promise<AppData> {
      const { user, data } = me();
      return save(user.id, { ...data, tourDone: true });
    },

    /** Вернуть демо-базу в исходное состояние (все роли, заявки и выплаты) */
    async resetDemo(): Promise<void> {
      await delay(500);
      const { user, data } = me();
      const demo = buildDemoDb();
      // аккаунт из настоящего Telegram в демо-базе не описан: оставляем его с пустой историей
      if (!demo.users[user.id]) {
        demo.users[user.id] = user;
        demo.data[user.id] = { ...emptyUserData(), settings: data.settings };
      }
      demo.data[user.id].tourDone = data.tourDone;
      // офферы, добавленные админом, сохраняем
      const { offers, offerEdits } = readDb();
      demo.offers = offers;
      demo.offerEdits = offerEdits;
      replaceDb(demo);
    },

    /** POST /api/me/payouts — заявка на вывод */
    async requestPayout(p: { amount: number; method: PayoutMethod; requisites: string }): Promise<AppData> {
      await delay(400);
      const { user } = me();
      const { balance, payouts } = buildView(readDb(), user.id).data;
      const amount = Math.round(p.amount * 100) / 100;
      if (payouts.some((x) => x.status === 'requested' || x.status === 'processing')) throw new ApiError('Дождитесь решения по текущей заявке');
      if (!(amount >= PAYOUT_RULES.minAmount)) throw new ApiError(`Минимальная сумма вывода ${PAYOUT_RULES.minAmount} грн`);
      if (amount > balance.available) throw new ApiError('На балансе нет такой суммы');
      const bad = p.method === 'card' ? validateCard(p.requisites) : validateIban(p.requisites);
      if (bad) throw new ApiError(bad);
      const now = new Date().toISOString();
      const db = writeDb((d) => {
        const last = Math.max(1000, ...d.payouts.map((x) => Number(x.number.slice(3)) || 0));
        d.payouts.push({
          id: uid('po_'),
          number: `PO-${last + 1}`,
          userId: user.id,
          userName: user.name,
          amount,
          method: p.method,
          requisites: p.method === 'card' ? normalizeCard(p.requisites) : normalizeIban(p.requisites),
          status: 'requested',
          createdAt: now,
          updatedAt: now,
        });
      });
      return buildView(db, user.id).data;
    },
  },

  folder: {
    /** POST /api/folder/:offerId — любой действующий оффер открыт любому промоутеру */
    async save(offerId: string): Promise<AppData> {
      const { user, data } = me();
      const offer = getOffer(offerId);
      if (!offer) throw new ApiError('Оффер не найден');
      if (!offer.isActive) throw new ApiError('Оффер приостановлен');
      if (data.savedOffers.some((s) => s.offerId === offerId)) return save(user.id, data);
      writeDb((db) => void issueTag(db, user.id, offer));
      return save(user.id, { ...data, savedOffers: [makeSavedOffer(offerId), ...data.savedOffers] });
    },

    /** DELETE /api/folder/:offerId */
    async remove(offerId: string): Promise<AppData> {
      const { user, data } = me();
      return save(user.id, { ...data, savedOffers: data.savedOffers.filter((s) => s.offerId !== offerId) });
    },

    /** POST /api/folder/restore — вернуть удалённый оффер вместе со статистикой (отмена удаления) */
    async restore({ offerId, savedAt, clicks, conversions, earned }: SavedOffer): Promise<AppData> {
      const { user, data } = me();
      if (data.savedOffers.some((s) => s.offerId === offerId)) return save(user.id, data);
      return save(user.id, { ...data, savedOffers: [...data.savedOffers, { offerId, savedAt, clicks, conversions, earned }].sort((a, b) => b.savedAt.localeCompare(a.savedAt)) });
    },
  },

  bookings: {
    /** GET /api/bookings/mine — заявки клиентов, пришедших по ссылкам промоутера */
    async mine(): Promise<Booking[]> {
      const { user } = me();
      return readDb()
        .bookings.filter((b) => b.promoterId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    /**
     * POST /api/bookings/:id/prepayment — шаг 1: предоплата пришла.
     * Оба шага на сервере вызовет мини-апп партнёра. Пока его нет, в демо их отмечает админ.
     */
    async confirmPrepayment(id: string): Promise<Booking> {
      await delay(300);
      requireUser('admin');
      const b = findBooking(id);
      if (b.status !== 'waiting') throw new ApiError('Предоплата по этой заявке уже подтверждена');
      return putBooking({ ...b, status: 'in_work', confirmedAt: new Date().toISOString() });
    },

    /** POST /api/bookings/:id/complete — шаг 2: клиент приехал и доплатил, продажа засчитывается */
    async complete(id: string, finalAmount: number): Promise<Booking> {
      await delay(300);
      requireUser('admin');
      const b = findBooking(id);
      if (b.status !== 'in_work') throw new ApiError('Сначала подтвердите предоплату');
      const sum = Math.round(finalAmount);
      if (!(sum > 0)) throw new ApiError('Укажите итоговую сумму');
      if (sum < b.prepayment) throw new ApiError('Итоговая сумма не может быть меньше предоплаты');
      const data = readDb().data[b.promoterId];
      if (!data) throw new ApiError('Промоутер не найден');
      const done = completeBooking(b, data, sum);
      writeDb((d) => void (d.data[b.promoterId] = done.data));
      return putBooking(done.booking);
    },
  },

  admin: {
    /** GET /api/admin/summary */
    async summary(): Promise<AdminSummary> {
      requireUser('admin');
      const db = readDb();
      const r = replayOf(db);
      const sales = allSales(db);
      const promoters = promotersOf(db);
      const kop = (list: { amount: number }[]) => list.reduce((a, t) => a + Math.round(t.amount * 100), 0);
      const turnover = sales.reduce((a, s) => a + s.check, 0);
      const pool = sales.reduce((a, s) => a + Math.round(s.check * s.poolPercent), 0);
      const sellers = kop(promoters.flatMap((u) => db.data[u.id].transactions));
      const network = kop(promoters.flatMap((u) => networkTransactions(db, r, sales, u.id)).filter((t) => t.status !== 'waiting'));
      const clients = kop(
        db.bookings.flatMap((b) => splitForBooking(db, r, b)?.lines.filter((l) => l.received && (l.id === 'friend' || l.id === 'cashback')) ?? []),
      );
      return {
        salesCount: sales.length,
        turnover,
        pool: pool / 100,
        sellers: sellers / 100,
        network: network / 100,
        clients: clients / 100,
        platform: (pool - sellers - network - clients) / 100,
        review: db.bookings.filter(needsReview).length,
        payoutsWaiting: db.payouts.filter((p) => p.status === 'requested' || p.status === 'processing').length,
      };
    },

    /** GET /api/admin/bookings */
    async bookings(): Promise<{ booking: Booking; split: BookingSplit | null }[]> {
      requireUser('admin');
      const db = readDb();
      const r = replayOf(db);
      return db.bookings.map((booking) => ({ booking, split: splitForBooking(db, r, booking) }));
    },

    /** POST /api/admin/bookings/:id/reviewed — расхождение разобрано */
    async markReviewed(id: string): Promise<void> {
      requireUser('admin');
      putBooking({ ...findBooking(id), reviewedAt: new Date().toISOString() });
    },

    /** GET /api/admin/payouts — hasFrozen: у промоутера есть замороженная метка, перед выплатой стоит проверить */
    async payouts(): Promise<(Payout & { hasFrozen: boolean })[]> {
      requireUser('admin');
      const { payouts, tags } = readDb();
      const frozen = new Set(Object.values(tags).filter((t) => t.frozen).map((t) => t.userId));
      return payouts.map((p) => ({ ...p, hasFrozen: frozen.has(p.userId) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    takePayout: async (id: string) => setPayout(id, ['requested'], { status: 'processing' }),
    markPaid: async (id: string) => setPayout(id, ['processing'], { status: 'paid' }),
    async rejectPayout(id: string, reason: string) {
      if (reason.trim().length < 3) throw new ApiError('Напишите причину отказа');
      return setPayout(id, ['requested', 'processing'], { status: 'rejected', reason: reason.trim() });
    },

    /** GET /api/admin/tags — реестр меток: сначала те, где есть нарушения */
    async tags(): Promise<TagRow[]> {
      requireUser('admin');
      const db = readDb();
      const weight = (t: Tag) => (t.status === 'blocked' || t.frozen ? 2 : t.status === 'paused' || t.warnings ? 1 : 0);
      return Object.values(db.tags)
        .map((tag) => ({
          tag,
          userName: db.users[tag.userId]?.name ?? '',
          offerTitle: getOffer(tag.offerId)?.title ?? tag.offerId,
          earned: (db.data[tag.userId]?.transactions ?? []).filter((t) => t.offerId === tag.offerId).reduce((a, t) => a + t.amount, 0),
          ...tagCounters(tag, db.data[tag.userId], db.bookings),
        }))
        .sort((a, b) => weight(b.tag) - weight(a.tag) || b.clicks - a.clicks);
    },

    /** PATCH /api/admin/tags/:code — статус метки и заморозка комиссий. Остальных меток это не касается */
    async updateTag(code: string, patch: TagPatch): Promise<Tag> {
      await delay(200);
      if ((patch.status !== 'active' || patch.frozen) && patch.reason.trim().length < 3) throw new ApiError('Напишите причину, её увидит промоутер');
      return setTag(code, () => ({ ...patch, reason: patch.reason.trim() || undefined }));
    },

    /** POST /api/admin/tags/:code/warnings — предупреждение, метка продолжает работать */
    async warnTag(code: string, reason: string): Promise<Tag> {
      await delay(200);
      if (reason.trim().length < 3) throw new ApiError('Напишите причину, её увидит промоутер');
      return setTag(code, (t) => ({ warnings: t.warnings + 1, reason: reason.trim() }));
    },

    /** POST /api/admin/offers — новый оффер сразу попадает в каталог */
    async saveOffer(form: OfferForm, id?: string): Promise<Offer> {
      await delay(300);
      requireUser('admin');
      const bad = Object.values(validateOffer(form)).find(Boolean);
      if (bad) throw new ApiError(bad);
      const base = id ? baseOffer(id) : undefined;
      if (base) {
        writeDbStrict((db) => {
          setEdit(db, base.id, editFromForm(form, base, db.offerEdits[base.id]));
        });
        return getOffer(base.id)!;
      }
      const prev = id ? readDb().offers.find((o) => o.id === id) : undefined;
      if (id && !prev) throw new ApiError('Оффер не найден');
      const row: OfferRow = makeOfferRow(form, allOffers(), prev);
      writeDbStrict((db) => {
        db.offers = prev ? db.offers.map((o) => (o.id === id ? row : o)) : [row, ...db.offers];
      });
      return getOffer(row.id)!;
    },

    /** PATCH /api/admin/offers/:id — снять с каталога или вернуть. Прошлые продажи сохраняются */
    async setOfferActive(id: string, isActive: boolean): Promise<void> {
      requireUser('admin');
      const base = baseOffer(id);
      writeDb((db) => {
        if (base) return setEdit(db, id, diffFromBase({ ...db.offerEdits[id], isActive }, base));
        db.offers = db.offers.map((o) => (o.id === id ? { ...o, isActive } : o));
      });
    },

    /** DELETE /api/admin/offers/:id/edits — вернуть оффер к тому, что записано в data.js */
    async resetOffer(id: string): Promise<void> {
      requireUser('admin');
      const base = baseOffer(id);
      if (!base) throw new ApiError('Оффер не найден');
      writeDb((db) => setEdit(db, id, undefined));
    },

    /** GET /api/admin/promoters */
    async promoters(): Promise<PromoterRow[]> {
      requireUser('admin');
      const db = readDb();
      const r = replayOf(db);
      return promotersOf(db)
        .map((u) => ({
          user: { ...u, role: r.roleIn(u.id, r.current) },
          monthSales: r.salesIn(u.id, r.current),
          teamSize: r.children(u.id).length,
          mentorName: u.mentorId ? db.users[u.mentorId]?.name : undefined,
        }))
        .sort((a, b) => roleIndex(b.user.role) - roleIndex(a.user.role) || b.monthSales - a.monthSales);
    },

    /** GET /api/admin/promoters/:id — кабинет любого промоутера глазами админа */
    async promoter(id: string): Promise<{ user: User; data: AppData }> {
      requireUser('admin');
      return buildView(readDb(), id);
    },
  },
};
