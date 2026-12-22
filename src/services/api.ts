import { PAYOUT_RULES, type OfferEdit, type OfferRow } from '@/data/config';
import { allOffers, baseOffer, getOffer } from '@/data/offers';
import { roleIndex } from '@/data/ranks';
import { randomToken } from '@/lib/crypto';
import { uid } from '@/lib/random';
import { normalizeCard, normalizeIban, validateCard, validateIban } from '@/lib/validation';
import type { AccountKind, AppData, Booking, Offer, Payout, PayoutMethod, User, UserData, UserSettings } from '@/types';
import { completeBooking, makeBookingNumber } from './bookings';
import { prepaymentFor } from './calc';
import { ApiError, delay, invalidateDb, readDb, readSession, replaceDb, writeDb, writeDbStrict, writeSession, type DbSchema } from './db';
import { allSales, buildView, networkTransactions, promotersOf, replayOf, splitForBooking, type BookingSplit } from './ledger';
import { buildDemoDb, emptyUserData, makeSavedOffer } from './seed';
import { simulateActivity } from './simulation';
import { diffFromBase, editFromForm, makeOfferRow, validateOffer, type OfferForm } from './offerForm';
import { bookingAlerts, needsReview, restOf, surveyIsOpen, surveyQuestions } from './survey';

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

/** Демо-база создаётся при первом запуске */
export const ensureSeed = (): void => {
  if (!Object.keys(readDb().users).length) replaceDb(buildDemoDb());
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

/** Заявку меняет только её партнёр или админ */
const requireBusiness = (offerId: string): User => {
  const user = requireUser('partner', 'admin');
  if (user.kind === 'partner' && user.businessId !== offerId) throw new ApiError('Это заявка другого бизнеса');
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

export interface PromoterRow {
  user: User;
  monthSales: number;
  teamSize: number;
  mentorName?: string;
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

    /** POST /api/auth/telegram/staff — вход партнёра или админа: Telegram должен быть заранее привязан к роли */
    async loginStaff(kind: 'partner' | 'admin', tg: TelegramLogin): Promise<User> {
      await delay(500);
      const user = Object.values(fresh().users).find((u) => u.telegramId === tg.user.id && u.kind === kind);
      if (!user) throw new ApiError(kind === 'partner' ? 'Ваш Telegram не подключён как партнёр' : 'У этого Telegram нет прав администратора');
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
      const { data: next, newClicks, newBookings } = simulateActivity(user, data, readDb().bookings, minHours);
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
      // офферы, добавленные админом, и вход их партнёров сохраняем
      const { offers, offerEdits, users } = readDb();
      demo.offers = offers;
      demo.offerEdits = offerEdits;
      Object.keys(offerEdits).forEach((id) => {
        const p = demo.users[`partner_${id}`];
        if (p) p.name = getOffer(id)?.title ?? p.name;
      });
      offers.forEach((o) => {
        const p = users[`partner_${o.id}`];
        if (p) demo.users[p.id] = p;
      });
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
      return save(user.id, { ...data, savedOffers: [makeSavedOffer(user, offerId), ...data.savedOffers] });
    },

    /** DELETE /api/folder/:offerId */
    async remove(offerId: string): Promise<AppData> {
      const { user, data } = me();
      return save(user.id, { ...data, savedOffers: data.savedOffers.filter((s) => s.offerId !== offerId) });
    },

    /** POST /api/folder/restore — вернуть удалённый оффер вместе со статистикой (отмена удаления) */
    async restore(saved: UserData['savedOffers'][number]): Promise<AppData> {
      const { user, data } = me();
      if (data.savedOffers.some((s) => s.offerId === saved.offerId)) return save(user.id, data);
      return save(user.id, { ...data, savedOffers: [...data.savedOffers, saved].sort((a, b) => b.savedAt.localeCompare(a.savedAt)) });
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

    /** GET /api/booking-link/:ref/:offerCode — данные для экрана записи клиента */
    async context(ref: string, offerCode: string): Promise<{ offer: Offer; promoterName: string }> {
      await delay(200);
      fresh();
      const offer = allOffers().find((o) => o.code.toLowerCase() === offerCode.toLowerCase());
      if (!offer || !offer.isActive) throw new ApiError('Оффер не найден или приостановлен');
      const promoter = promotersOf(fresh()).find((u) => u.referralCode === ref.toUpperCase());
      if (!promoter) throw new ApiError('Ссылка недействительна');
      return { offer, promoterName: promoter.name };
    },

    /** POST /api/bookings — клиент оставляет заявку и прикладывает скриншот предоплаты */
    async create(p: {
      ref: string;
      offerCode: string;
      /** Номер заявки друга, по чьей рекомендации пришёл клиент */
      friendOf?: string;
      clientName: string;
      clientPhone: string;
      visitAt: string;
      comment?: string;
      prepaymentProof: string;
    }): Promise<Booking> {
      await delay(400);
      const { offer } = await api.bookings.context(p.ref, p.offerCode);
      const db = fresh();
      const promoter = promotersOf(db).find((u) => u.referralCode === p.ref.toUpperCase())!;
      const booking: Booking = {
        id: uid('bk_'),
        number: makeBookingNumber(db.bookings),
        offerId: offer.id,
        offerTitle: offer.title,
        promoterId: promoter.id,
        promoterName: promoter.name,
        clientName: p.clientName.trim(),
        clientPhone: p.clientPhone.trim(),
        comment: p.comment?.trim() || undefined,
        visitAt: p.visitAt,
        total: offer.price,
        poolPercent: offer.commissionPercent,
        prepayment: prepaymentFor(offer.price),
        prepaymentProof: p.prepaymentProof,
        status: 'waiting',
        createdAt: new Date().toISOString(),
        friendOf: db.bookings.find((b) => b.number === p.friendOf)?.number,
      };
      writeDb((d) => void d.bookings.push(booking));
      return booking;
    },

    /** GET /api/bookings/:number — статус заявки для клиента и ссылка для друга */
    async get(number: string): Promise<{ booking: Booking; ref: string }> {
      const booking = findBooking(number);
      return { booking, ref: readDb().users[booking.promoterId]?.referralCode ?? '' };
    },

    /** POST /api/bookings/:number/survey — ответ клиента на один вопрос. Ответ сохраняется сразу и не меняется */
    async answer(number: string, questionId: string | null, value: boolean, demo = false): Promise<Booking> {
      const b = findBooking(number);
      if (!demo && !surveyIsOpen(b)) throw new ApiError('Опрос откроется после визита');
      if (b.survey?.finished) throw new ApiError('Вы уже ответили на опрос');
      const answers = { ...b.survey?.answers };
      const last = surveyQuestions[surveyQuestions.length - 1]?.id;
      // null — клиент пропустил последний вопрос
      const id = questionId ?? last;
      if (questionId) {
        if (questionId in answers) throw new ApiError('Вы уже ответили на этот вопрос');
        answers[questionId] = value;
      }
      return putBooking({
        ...b,
        survey: {
          answers,
          askedRest: b.survey?.askedRest ?? restOf(b),
          answeredAt: new Date().toISOString(),
          finished: answers.visited === false || id === last,
        },
      });
    },

    /** GET /api/partner/:offerId/bookings — заявки бизнеса: только своему партнёру или админу */
    async forPartner(offerId: string): Promise<Booking[]> {
      requireBusiness(offerId);
      return readDb().bookings.filter((b) => b.offerId === offerId);
    },

    /** POST /api/partner/bookings/:id/prepayment — шаг 1: партнёр сверил поступление предоплаты */
    async confirmPrepayment(id: string): Promise<Booking> {
      await delay(300);
      const b = findBooking(id);
      requireBusiness(b.offerId);
      if (b.status !== 'waiting') throw new ApiError('Предоплата по этой заявке уже подтверждена');
      return putBooking({ ...b, status: 'in_work', confirmedAt: new Date().toISOString() });
    },

    /** POST /api/partner/bookings/:id/complete — шаг 2: клиент приехал и доплатил, продажа засчитывается */
    async complete(id: string, finalAmount: number): Promise<Booking> {
      await delay(300);
      const b = findBooking(id);
      requireBusiness(b.offerId);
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

    /** GET /api/admin/payouts */
    async payouts(): Promise<Payout[]> {
      requireUser('admin');
      return [...readDb().payouts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    takePayout: async (id: string) => setPayout(id, ['requested'], { status: 'processing' }),
    markPaid: async (id: string) => setPayout(id, ['processing'], { status: 'paid' }),
    async rejectPayout(id: string, reason: string) {
      if (reason.trim().length < 3) throw new ApiError('Напишите причину отказа');
      return setPayout(id, ['requested', 'processing'], { status: 'rejected', reason: reason.trim() });
    },

    /** POST /api/admin/offers — новый оффер сразу попадает в каталог, а его партнёр получает вход */
    async saveOffer(form: OfferForm, id?: string): Promise<Offer> {
      await delay(300);
      requireUser('admin');
      const bad = Object.values(validateOffer(form)).find(Boolean);
      if (bad) throw new ApiError(bad);
      const base = id ? baseOffer(id) : undefined;
      if (base) {
        writeDbStrict((db) => {
          setEdit(db, base.id, editFromForm(form, base, db.offerEdits[base.id]));
          const partner = db.users[`partner_${base.id}`];
          if (partner) partner.name = form.title.trim();
        });
        return getOffer(base.id)!;
      }
      const prev = id ? readDb().offers.find((o) => o.id === id) : undefined;
      if (id && !prev) throw new ApiError('Оффер не найден');
      const row: OfferRow = makeOfferRow(form, allOffers(), prev);
      writeDbStrict((db) => {
        db.offers = prev ? db.offers.map((o) => (o.id === id ? row : o)) : [row, ...db.offers];
        const partnerId = `partner_${row.id}`;
        db.users[partnerId] = {
          ...(db.users[partnerId] ?? { id: partnerId, kind: 'partner', role: 'promoter', totalEarnings: 0, referralCode: '', businessId: row.id, createdAt: new Date().toISOString() }),
          name: row.title,
        };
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
      writeDb((db) => {
        setEdit(db, id, undefined);
        const partner = db.users[`partner_${id}`];
        if (partner) partner.name = base.title;
      });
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
