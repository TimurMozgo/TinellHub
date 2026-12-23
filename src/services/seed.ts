import { PAYOUT_RULES } from '@/data/config';
import { getOffer } from '@/data/offers';
import { daysAgo, toYmd } from '@/lib/date';
import { createRng, hashString, poisson, uid, type Rng } from '@/lib/random';
import type { Booking, DailyStat, Payout, PayoutStatus, SavedOffer, Survey, Tag, Transaction, User, UserData } from '@/types';
import { completeBooking, makeBookingNumber, receiptMock } from './bookings';
import { commissionFor, prepaymentFor } from './calc';
import type { DbSchema } from './db';
import { buildView } from './ledger';
import { restOf } from './survey';
import { issueTag, tagOf } from './tags';

export const emptyUserData = (): UserData => ({
  savedOffers: [],
  transactions: [],
  dailyStats: [],
  settings: { notifications: true, haptics: true },
  lastSyncAt: new Date().toISOString(),
});

export const makeSavedOffer = (offerId: string, savedAt = new Date()): SavedOffer => ({
  offerId,
  savedAt: savedAt.toISOString(),
  clicks: 0,
  conversions: 0,
  earned: 0,
});

/** Профиль трафика оффера для пользователя: клики в день и конверсия */
export const trafficProfile = (userId: string, offerId: string) => {
  const rng = createRng(hashString(`${userId}:${offerId}`));
  return { clicksPerDay: 3 + rng.next() * 7, cr: 0.015 + rng.next() * 0.035 };
};

const randomTime = (date: Date, rng: Rng): Date => {
  const d = new Date(date);
  d.setHours(rng.int(9, 22), rng.int(0, 59), rng.int(0, 59), 0);
  return d;
};

export const generateHistory = (
  user: User,
  offerIds: string[],
  days: number,
  rng: Rng,
  now = new Date(),
): { dailyStats: DailyStat[]; transactions: Transaction[] } => {
  const dailyStats: DailyStat[] = [];
  const transactions: Transaction[] = [];
  for (const offerId of offerIds) {
    const offer = getOffer(offerId);
    if (!offer) continue;
    const { clicksPerDay, cr } = trafficProfile(user.id, offerId);
    for (let d = days; d >= 0; d--) {
      const date = daysAgo(d, now);
      // рост активности со временем + выходные активнее
      const growth = 0.55 + (0.9 * (days - d)) / days;
      const weekend = [0, 6].includes(date.getDay()) ? 1.25 : 1;
      const clicks = poisson(clicksPerDay * growth * weekend, rng.next);
      const conversions = Math.min(clicks, poisson(clicks * cr, rng.next));
      for (let i = 0; i < conversions; i++) {
        const check = Math.round((offer.price * (0.7 + rng.next() * 0.6)) / 100) * 100;
        const amount = commissionFor(offer, check);
        const created = randomTime(date, rng);
        if (created.getTime() > now.getTime()) created.setTime(now.getTime() - rng.int(5, 120) * 60000);
        transactions.push({
          id: `tx_${offerId}_${d}_${i}_${rng.int(1000, 9999)}`,
          kind: 'sale',
          offerId,
          offerTitle: offer.title,
          amount,
          check,
          poolPercent: offer.commissionPercent,
          status: 'available',
          createdAt: created.toISOString(),
        });
      }
      if (clicks > 0) dailyStats.push({ date: toYmd(date), offerId, clicks });
    }
  }
  transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { dailyStats, transactions };
};

const CLIENT_NAMES = [
  'Андрей Смирнов', 'Ольга Иванова', 'Сергей Попов', 'Анна Васильева', 'Павел Новиков', 'Юлия Михайлова',
  'Максим Егоров', 'Елена Захарова', 'Кирилл Сорокин', 'Дарья Миронова', 'Олег Титов', 'Наталья Белова',
];

export const randomPhone = (rnd: () => number): string => {
  const d = () => Math.floor(rnd() * 10);
  const ops = ['50', '63', '66', '67', '68', '73', '93', '95', '96', '97', '98', '99'];
  return `+380 ${ops[Math.floor(rnd() * ops.length)]} ${d()}${d()}${d()} ${d()}${d()} ${d()}${d()}`;
};

/** Время записи: через dayOffset дней, в рабочие часы с шагом 30 минут */
export const visitTime = (dayOffset: number, rnd: () => number, now = new Date()): Date => {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(10 + Math.floor(rnd() * 10), rnd() < 0.5 ? 0 : 30, 0, 0);
  return d;
};

export const makeClientBooking = (
  p: { user: User; offerId: string; existing: Booking[]; rnd: () => number; createdAt: Date; visitAt: Date; clientName?: string; tagCode?: string },
): Booking => {
  const offer = getOffer(p.offerId)!;
  const total = Math.round((offer.price * (0.8 + p.rnd() * 0.4)) / 100) * 100;
  const prepayment = prepaymentFor(total);
  const clientName = p.clientName ?? CLIENT_NAMES[Math.floor(p.rnd() * CLIENT_NAMES.length)];
  return {
    id: uid('bk_'),
    number: makeBookingNumber(p.existing, p.rnd),
    offerId: offer.id,
    offerTitle: offer.title,
    promoterId: p.user.id,
    promoterName: p.user.name,
    tagCode: p.tagCode,
    clientName,
    clientPhone: randomPhone(p.rnd),
    visitAt: p.visitAt.toISOString(),
    total,
    poolPercent: offer.commissionPercent,
    prepayment,
    prepaymentProof: receiptMock(prepayment, clientName),
    status: 'waiting',
    createdAt: p.createdAt.toISOString(),
  };
};

/** Человек в демо-команде: сколько продаж он сделал два месяца назад, в прошлом и в этом месяце */
interface DemoPerson {
  id: string;
  name: string;
  mentorId?: string;
  code: string;
  username: string;
  sales: [number, number, number];
  offers: string[];
  /** Сколько месяцев назад пришёл в хаб */
  joined: number;
}

export const DEMO_PROMOTER = 'demo_timur';

/** Какими промоутерами можно войти в демо, чтобы проверить каждый ранг */
export const DEMO_PROMOTERS: { id: string; label: string }[] = [
  { id: 'demo_timur', label: 'Тимур — Лидер' },
  { id: 'demo_oleg', label: 'Олег — Менеджер, пригласил Тимура' },
  { id: 'demo_vanya', label: 'Ваня — Консультант в команде Тимура' },
  { id: 'demo_sveta', label: 'Света — Промоутер, 2 из 3 продаж' },
];

const TIMUR_OFFERS = ['barber', 'quad', 'fitness', 'spa', 'autoservice'];

const PEOPLE: DemoPerson[] = [
  { id: 'demo_oleg', name: 'Олег Менеджер', code: 'OLEG100', username: 'oleg_demo', sales: [4, 5, 3], offers: ['catering', 'english', 'glamping'], joined: 3 },
  { id: DEMO_PROMOTER, name: 'Тимур Демо', mentorId: 'demo_oleg', code: 'TIMUR777', username: 'timur_demo', sales: [0, 0, 0], offers: TIMUR_OFFERS, joined: 3 },
  { id: 'demo_vanya', name: 'Ваня Орлов', mentorId: DEMO_PROMOTER, code: 'VANYA201', username: 'vanya_demo', sales: [0, 4, 4], offers: ['barber', 'karting', 'spa'], joined: 1 },
  { id: 'demo_marina', name: 'Марина Кузнецова', mentorId: DEMO_PROMOTER, code: 'MARINA202', username: 'marina_demo', sales: [0, 5, 3], offers: ['nails', 'spa', 'yoga'], joined: 1 },
  { id: 'demo_denis', name: 'Денис Лебедев', mentorId: DEMO_PROMOTER, code: 'DENIS203', username: 'denis_demo', sales: [0, 3, 3], offers: ['quad', 'autoservice'], joined: 1 },
  { id: 'demo_sveta', name: 'Света Павлова', mentorId: DEMO_PROMOTER, code: 'SVETA204', username: 'sveta_demo', sales: [0, 0, 2], offers: ['barber', 'nails'], joined: 0 },
  { id: 'demo_lena', name: 'Лена Волкова', mentorId: DEMO_PROMOTER, code: 'LENA205', username: 'lena_demo', sales: [0, 1, 0], offers: ['yoga'], joined: 1 },
  { id: 'demo_kostya', name: 'Костя Белов', mentorId: 'demo_vanya', code: 'KOSTYA301', username: 'kostya_demo', sales: [0, 0, 3], offers: ['karting', 'quad'], joined: 0 },
  ...(['anya', 'igor'] as const).flatMap((k, n): DemoPerson[] => {
    const lead: DemoPerson = {
      id: `demo_${k}`, name: k === 'anya' ? 'Аня Соколова' : 'Игорь Морозов', mentorId: 'demo_oleg', code: `${k.toUpperCase()}10${n + 1}`,
      username: `${k}_demo`, sales: [6, 7, 4], offers: ['fitness', 'detailing', 'english'], joined: 3,
    };
    const names = k === 'anya' ? ['Вероника Лис', 'Руслан Гарипов', 'Мария Ткач'] : ['Никита Фёдоров', 'София Кравец', 'Артём Бойко'];
    return [
      lead,
      ...names.map((name, i): DemoPerson => ({
        id: `demo_${k}_${i}`, name, mentorId: lead.id, code: `${k.toUpperCase()}40${i}`, username: `${k}_team_${i}`,
        sales: [3, 4, 3], offers: ['spa', 'quad', 'karting'], joined: 2,
      })),
    ];
  }),
];

const salesFor = (p: DemoPerson, now: Date): Transaction[] => {
  const rng = createRng(hashString(p.id));
  return p.sales.flatMap((count, k) => {
    const from = new Date(now.getFullYear(), now.getMonth() - (2 - k), 1).getTime();
    const to = Math.min(new Date(now.getFullYear(), now.getMonth() - (1 - k), 1).getTime(), now.getTime()) - 60_000;
    return Array.from({ length: count }, (_, i): Transaction => {
      const offer = getOffer(p.offers[i % p.offers.length])!;
      const check = Math.round((offer.price * (0.8 + rng.next() * 0.4)) / 100) * 100;
      const at = new Date(from + Math.max(0, to - from) * ((i + 0.2 + rng.next() * 0.6) / count));
      return {
        id: `tx_${p.id}_${k}_${i}`,
        kind: 'sale',
        offerId: offer.id,
        offerTitle: offer.title,
        amount: commissionFor(offer, check),
        check,
        poolPercent: offer.commissionPercent,
        status: 'available',
        createdAt: at.toISOString(),
      };
    });
  });
};

const answered = (b: Booking, answers: Record<string, boolean>): Survey => ({
  answers,
  askedRest: restOf(b),
  answeredAt: new Date(new Date(b.visitAt).getTime() + 3.5 * 3_600_000).toISOString(),
  finished: true,
});

const ALL_YES = { visited: true, liked: true, on_time: true, recommend: true, paid: true };

/**
 * Демо-база: структура из 16 промоутеров с тремя месяцами продаж и личными метками, админ,
 * заявки во всех статусах, ответы на опрос и выплаты.
 */
export const buildDemoDb = (now = new Date()): DbSchema => {
  const db: DbSchema = { version: 3, users: {}, data: {}, bookings: [], payouts: [], offers: [], offerEdits: {}, tags: {} };
  const monthsAgo = (n: number) => new Date(now.getFullYear(), now.getMonth() - n, 1).toISOString();
  const base = { role: 'promoter' as const, totalEarnings: 0, referralCode: '', createdAt: monthsAgo(3) };

  PEOPLE.forEach((p) => {
    const user: User = {
      ...base, id: p.id, kind: 'promoter', name: p.name, mentorId: p.mentorId, referralCode: p.code, telegramUsername: p.username, createdAt: monthsAgo(p.joined),
    };
    db.users[p.id] = user;
    let dailyStats: DailyStat[] = [];
    let transactions = salesFor(p, now);
    if (p.id === DEMO_PROMOTER) ({ dailyStats, transactions } = generateHistory(user, p.offers, 80, createRng(hashString(p.id)), now));
    else {
      // переходы, из которых получились эти продажи
      dailyStats = transactions.map((t, i) => ({ date: toYmd(new Date(t.createdAt)), offerId: t.offerId, clicks: 14 + ((i * 7) % 19) }));
    }
    const savedOffers = p.offers.map((id) => {
      const own = transactions.filter((t) => t.offerId === id);
      return {
        ...makeSavedOffer(id, new Date(user.createdAt)),
        clicks: dailyStats.filter((d) => d.offerId === id).reduce((a, d) => a + d.clicks, 0),
        conversions: own.length,
        earned: own.reduce((a, t) => a + t.amount, 0),
      };
    });
    db.data[p.id] = { ...emptyUserData(), savedOffers, transactions, dailyStats, lastSyncAt: now.toISOString() };
    p.offers.forEach((id) => issueTag(db, p.id, getOffer(id)!, new Date(user.createdAt)));
  });

  // Метки с нарушениями, чтобы у админа были видны все статусы
  const punish = (userId: string, offerId: string, patch: Partial<Tag>) => Object.assign(tagOf(db, userId, offerId)!, patch, { updatedAt: daysAgo(1, now).toISOString() });
  punish('demo_lena', 'yoga', { status: 'paused', warnings: 1, reason: 'Жалоба на рассылку в чужом чате, проверяем' });
  punish('demo_denis', 'autoservice', { status: 'blocked', frozen: true, warnings: 2, reason: 'Повторная рассылка незнакомым людям' });

  db.users.admin = { ...base, id: 'admin', kind: 'admin', name: 'Админ TinellHub' };

  // Заявки
  const rng = createRng(hashString('demo:bookings'));
  type Step = { who?: string; offerId?: string; status: Booking['status']; day: number; survey?: Record<string, boolean>; friend?: boolean };
  const plan: Step[] = [
    { status: 'waiting', day: 0 },
    { status: 'waiting', day: 1 },
    { status: 'waiting', day: 2 },
    { status: 'waiting', day: 3 },
    { status: 'in_work', day: 0 },
    { status: 'in_work', day: 0 },
    { status: 'in_work', day: 1 },
    { status: 'in_work', day: 2 },
    // клиент подтвердил визит, а партнёр заявку не закрыл
    { status: 'in_work', day: -1, survey: ALL_YES },
    { status: 'done', day: -1, survey: ALL_YES },
    { status: 'done', day: -2, survey: { visited: true, liked: true, on_time: false, recommend: true, paid: false } },
    { status: 'done', day: -4, survey: ALL_YES, friend: true },
    { status: 'done', day: -3 },
    // одна продажа до ранга Консультант у Светы
    { who: 'demo_sveta', offerId: 'barber', status: 'in_work', day: 0 },
    { who: 'demo_sveta', offerId: 'nails', status: 'waiting', day: 1 },
    { who: 'demo_lena', offerId: 'yoga', status: 'in_work', day: 0 },
  ];
  plan.forEach((step, i) => {
    const user = db.users[step.who ?? DEMO_PROMOTER];
    const visitAt = visitTime(step.day, rng.next, now);
    const createdAt = new Date(Math.min(now.getTime() - rng.int(20, 600) * 60000, visitAt.getTime() - 86_400_000));
    const offerId = step.offerId ?? TIMUR_OFFERS[i % TIMUR_OFFERS.length];
    let b = makeClientBooking({
      user, offerId, tagCode: tagOf(db, user.id, offerId)?.code, existing: db.bookings, rnd: rng.next, createdAt, visitAt, clientName: CLIENT_NAMES[i % CLIENT_NAMES.length],
    });
    if (step.status !== 'waiting') b = { ...b, status: 'in_work', confirmedAt: new Date(createdAt.getTime() + 40 * 60000).toISOString() };
    if (step.status === 'done') {
      const done = completeBooking(b, db.data[user.id], b.total, new Date(visitAt.getTime() + 90 * 60000));
      b = done.booking;
      db.data[user.id] = done.data;
    }
    if (step.friend) b = { ...b, friendOf: db.bookings.find((x) => x.status === 'done')?.number };
    if (step.survey) b = { ...b, survey: answered(b, step.survey) };
    db.bookings.push(b);
  });

  // Выплаты: завершённые, отклонённая и две, которые ждут админа
  const pay = (userId: string, want: number, status: PayoutStatus, days: number, reason?: string) => {
    const free = buildView(db, userId, now).data.balance.available;
    const amount = Math.min(want, Math.floor(free / 100) * 100);
    if (amount < PAYOUT_RULES.minAmount) return;
    const at = daysAgo(days, now).toISOString();
    const p: Payout = {
      id: `po_${db.payouts.length + 1}`,
      number: `PO-${1001 + db.payouts.length}`,
      userId,
      userName: db.users[userId].name,
      amount,
      method: 'card',
      requisites: '4242424242424242',
      status,
      reason,
      createdAt: at,
      updatedAt: at,
    };
    db.payouts.push(p);
  };
  pay(DEMO_PROMOTER, 3000, 'paid', 35);
  pay(DEMO_PROMOTER, 2000, 'rejected', 20, 'Карта другого человека. Укажите свою карту');
  pay(DEMO_PROMOTER, 2000, 'paid', 12);
  pay('demo_anya', 1500, 'processing', 2);
  pay('demo_igor', 1000, 'requested', 0);
  return db;
};
