import type { OfferEdit, OfferRow } from '@/data/config';
import { allOffers, baseOffer, getOffer } from '@/data/offers';
import { randomToken } from '@/lib/crypto';
import { uid } from '@/lib/random';
import type { TelegramUser } from '@/lib/telegram';
import type { AccountKind, AppData, Booking, Offer, Payout, SavedOffer, Tag, User, UserData, UserSettings } from '@/types';
import { completeBooking } from './bookings';
import { ApiError, delay, invalidateDb, readDb, readSession, writeDb, writeDbStrict, writeSession, type DbSchema } from './db';
import { buildView, findInviter, type BookingSplit } from './ledger';
import { diffFromBase, editFromForm, makeOfferRow, OFFER_IN_USE, validateOffer, type OfferForm } from './offerForm';
import { checkPayout, type PayoutRequest } from './payout';
import { profileFrom } from './profile';
import { bookingAlerts } from './survey';
import { issueTag } from './tags';
import { emptyUserData, makeSavedOffer } from './userData';
import { bookingsView, payoutsView, promotersView, summaryView, tagsView, type AdminSummary, type PromoterRow, type TagPatch, type TagRow } from './views';

/**
 * Хаб без сервера: всё хранится в браузере. Работает, пока в data.js не указан server.url.
 * С сервером те же методы выполняет функция Supabase (server/api.ts), интерфейс у них общий.
 */

/** Свежая база: другая вкладка могла её изменить */
const fresh = (): DbSchema => {
  invalidateDb();
  return readDb();
};

const makeReferralCode = (): string => {
  const db = readDb();
  let code = '';
  do {
    code = `TH${Math.floor(Math.random() * 900000 + 100000)}`;
  } while (Object.values(db.users).some((u) => u.referralCode === code));
  return code;
};

const createUser = (p: Omit<User, 'role' | 'totalEarnings' | 'referralCode' | 'createdAt'>): User => {
  const user: User = { ...p, role: 'promoter', totalEarnings: 0, referralCode: makeReferralCode(), createdAt: new Date().toISOString() };
  writeDb((db) => {
    db.users[user.id] = user;
    if (user.kind === 'promoter') db.data[user.id] = emptyUserData();
  });
  return user;
};

/** Вне Telegram имени взять неоткуда */
const BROWSER_NAME: Record<AccountKind, string> = { promoter: 'Гость', admin: 'Администратор' };

const updateUser = (id: string, patch: Partial<User>): User => {
  const user = { ...fresh().users[id], ...patch };
  if (JSON.stringify(user) !== JSON.stringify(readDb().users[id])) writeDb((db) => void (db.users[id] = user));
  return user;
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

const inviterOf = (ref: string): User | undefined => findInviter(fresh(), ref);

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

export type TelegramLogin = { initData: string; user: TelegramUser; inviteRef?: string };

const setEdit = (db: DbSchema, id: string, edit: OfferEdit | undefined): void => {
  if (edit) db.offerEdits[id] = edit;
  else delete db.offerEdits[id];
};

export const localApi = {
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
      if (user) {
        updateUser(user.id, profileFrom(tg.user));
      } else {
        user = createUser({
          id: uid('u_'),
          kind: 'promoter',
          ...profileFrom(tg.user),
          mentorId: tg.inviteRef ? inviterOf(tg.inviteRef)?.id : undefined,
          telegramId: tg.user.id,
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

    /** Вход в обычном браузере, пока нет сервера: у каждой роли один аккаунт, он создаётся пустым при первом входе */
    async loginBrowser(kind: AccountKind): Promise<User> {
      await delay(400);
      const id = `browser_${kind}`;
      if (!fresh().users[id]) createUser({ id, kind, name: BROWSER_NAME[kind] });
      writeSession({ token: randomToken(), userId: id, createdAt: new Date().toISOString() });
      return kind === 'promoter' ? buildView(readDb(), id).user : readDb().users[id];
    },

    /** Показывать ли вход админа. Без сервера админом может стать любой в своём браузере */
    async isAdmin(): Promise<boolean> {
      return true;
    },

    /** GET /api/invite/:ref — кто пригласил (для стартового экрана) */
    async inviter(ref: string): Promise<string | null> {
      return inviterOf(ref)?.name ?? null;
    },

    /** GET /api/auth/me — при каждом открытии обновляет имя и фото: в Telegram их могли сменить */
    async me(tg?: TelegramUser): Promise<User | null> {
      const s = readSession();
      let user = s ? fresh().users[s.userId] : undefined;
      // на этом устройстве открыли хаб из другого аккаунта Telegram: чужой кабинет не показываем
      if (user && tg && user.telegramId !== tg.id) return null;
      if (user) user = updateUser(user.id, tg ? profileFrom(tg) : user.telegramId ? {} : { name: BROWSER_NAME[user.kind] });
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

    /** POST /api/me/payouts — заявка на вывод */
    async requestPayout(p: PayoutRequest): Promise<AppData> {
      await delay(400);
      const { user } = me();
      const { amount, requisites } = checkPayout(p, buildView(readDb(), user.id).data);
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
          requisites,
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
     * Оба шага на сервере вызовет мини-апп партнёра. Пока его нет, их отмечает админ.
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
      return summaryView(readDb());
    },

    /** GET /api/admin/bookings */
    async bookings(): Promise<{ booking: Booking; split: BookingSplit | null }[]> {
      requireUser('admin');
      return bookingsView(readDb());
    },

    /** POST /api/admin/bookings/:id/reviewed — расхождение разобрано */
    async markReviewed(id: string): Promise<void> {
      requireUser('admin');
      putBooking({ ...findBooking(id), reviewedAt: new Date().toISOString() });
    },

    /** GET /api/admin/payouts — hasFrozen: у промоутера есть замороженная метка, перед выплатой стоит проверить */
    async payouts(): Promise<(Payout & { hasFrozen: boolean })[]> {
      requireUser('admin');
      return payoutsView(readDb());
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
      return tagsView(readDb());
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

    /** DELETE /api/admin/offers/:id — насовсем, вместе с метками. Оффер с заявками удалить нельзя */
    async deleteOffer(id: string): Promise<void> {
      requireUser('admin');
      if (baseOffer(id)) throw new ApiError('Этот оффер записан в data.js, удалите его там');
      if (fresh().bookings.some((b) => b.offerId === id)) throw new ApiError(OFFER_IN_USE);
      writeDb((db) => {
        db.offers = db.offers.filter((o) => o.id !== id);
        db.tags = Object.fromEntries(Object.entries(db.tags).filter(([, t]) => t.offerId !== id));
        Object.values(db.data).forEach((d) => {
          d.savedOffers = d.savedOffers.filter((s) => s.offerId !== id);
          d.dailyStats = d.dailyStats.filter((s) => s.offerId !== id);
        });
      });
    },

    /** DELETE /api/admin/offers/:id/edits — вернуть оффер к тому, что записано в data.js */
    async resetOffer(id: string): Promise<void> {
      requireUser('admin');
      const base = baseOffer(id);
      if (!base) throw new ApiError('Оффер не найден');
      writeDb((db) => setEdit(db, id, undefined));
    },

    /** POST /api/admin/offers/:id/key — ключ для сервера партнёра */
    async issueOfferKey(_offerId: string): Promise<string> {
      throw new ApiError('Ключ можно выдать только на сервере');
    },

    /** GET /api/admin/promoters */
    async promoters(): Promise<PromoterRow[]> {
      requireUser('admin');
      return promotersView(readDb());
    },

    /** GET /api/admin/promoters/:id — кабинет любого промоутера глазами админа */
    async promoter(id: string): Promise<{ user: User; data: AppData }> {
      requireUser('admin');
      return buildView(readDb(), id);
    },
  },
};
