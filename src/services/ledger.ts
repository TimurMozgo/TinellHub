import { DEFAULT_POOL } from '@/data/config';
import { getOffer } from '@/data/offers';
import { roleIndex } from '@/data/ranks';
import { DAY_MS } from '@/lib/date';
import type { AppData, Balance, Booking, Payout, TeamMember, Transaction, TransactionStatus, User } from '@/types';
import { careerStatus, isActiveIn, monthOf, replayCareer, uplineOf, type Replay, type Sale } from './career';
import { shareAmount, splitSale } from './commission';
import type { DbSchema } from './db';
import { tagLink } from './links';
import { bookingAlerts } from './survey';
import { tagOf } from './tags';

/** Все расчёты денег и рангов идут отсюда: журнал продаж → ранги → доход каждого → баланс */

const statusByAge = (createdAt: string, offerId: string, now = Date.now()): TransactionStatus =>
  now - new Date(createdAt).getTime() < (getOffer(offerId)?.holdDays ?? 3) * DAY_MS ? 'pending' : 'available';

export const promotersOf = (db: DbSchema): User[] => Object.values(db.users).filter((u) => u.kind === 'promoter');

export const allSales = (db: DbSchema): Sale[] =>
  promotersOf(db).flatMap((u) =>
    (db.data[u.id]?.transactions ?? []).map((t) => ({
      id: t.id,
      sellerId: u.id,
      offerId: t.offerId,
      offerTitle: t.offerTitle,
      check: t.check,
      poolPercent: t.poolPercent ?? DEFAULT_POOL,
      createdAt: t.createdAt,
      bookingNumber: t.bookingNumber,
    })),
  );

export const replayOf = (db: DbSchema, now = new Date()): Replay => replayCareer(promotersOf(db), allSales(db), now);

/** Кто пригласил по коду. Приглашать можно с Консультанта: ссылка Промоутера никого не закрепляет */
export const findInviter = (db: DbSchema, ref: string): User | undefined => {
  const u = promotersOf(db).find((x) => x.referralCode === ref.toUpperCase());
  if (!u) return undefined;
  const r = replayOf(db);
  return roleIndex(r.roleIn(u.id, r.current)) >= roleIndex('consultant') ? u : undefined;
};

/** Доход человека с продаж его ветки. За прошлые месяцы без нормы доход не начисляется, в текущем — ждёт */
export const networkTransactions = (db: DbSchema, r: Replay, sales: Sale[], userId: string, now = Date.now()): Transaction[] =>
  sales.flatMap((s) => {
    if (s.sellerId === userId) return [];
    const month = monthOf(s.createdAt);
    const up = uplineOf(r, s.sellerId, month);
    const share = up.leader === userId ? 'leader' : up.manager === userId ? 'manager' : null;
    if (!share) return [];
    const active = isActiveIn(r, s.sellerId, month);
    if (!active && month !== r.current) return [];
    return [
      {
        id: `net_${s.id}`,
        kind: 'network' as const,
        offerId: s.offerId,
        offerTitle: s.offerTitle,
        amount: shareAmount(s.check, s.poolPercent, share),
        check: s.check,
        status: active ? statusByAge(s.createdAt, s.offerId, now) : ('waiting' as const),
        createdAt: s.createdAt,
        bookingNumber: s.bookingNumber,
        sellerName: db.users[s.sellerId]?.name,
      },
    ];
  });

const sum = (list: { amount: number }[]): number => list.reduce((a, x) => a + Math.round(x.amount * 100), 0) / 100;

export const balanceOf = (transactions: Transaction[], payouts: Payout[]): Balance => {
  const by = (s: TransactionStatus) => sum(transactions.filter((t) => t.status === s));
  const paid = sum(payouts.filter((p) => p.status === 'paid'));
  const inPayout = sum(payouts.filter((p) => p.status === 'requested' || p.status === 'processing'));
  const pending = by('pending');
  const free = by('available');
  const frozen = by('frozen');
  // Уже выведенные деньги вычитаем сначала из незамороженных: иначе заморозку можно было бы обойти выводом
  const rest = free + frozen - paid - inPayout;
  const available = Math.max(0, free - paid - inPayout);
  return {
    earned: Math.round((pending + free + frozen) * 100) / 100,
    pending,
    waiting: by('waiting'),
    frozen: Math.max(0, Math.round((rest - available) * 100) / 100),
    available: Math.round(available * 100) / 100,
    inPayout,
    paid,
  };
};

const teamOf = (db: DbSchema, r: Replay, sales: Sale[], network: Transaction[], userId: string): TeamMember[] => {
  const out: TeamMember[] = [];
  const seen = new Set([userId]);
  const income = new Map(network.filter((t) => t.status !== 'waiting').map((t) => [t.id, t]));
  const walk = (parent: string, level: number) => {
    for (const id of r.children(parent)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const u = db.users[id];
      const up = uplineOf(r, id, r.current);
      const own = sales.filter((s) => s.sellerId === id);
      const got = own.flatMap((s) => income.get(`net_${s.id}`) ?? []);
      out.push({
        id,
        name: u.name,
        photoUrl: u.photoUrl,
        role: r.roleIn(id, r.current),
        joinedAt: u.createdAt,
        level,
        viaName: level > 1 ? db.users[parent].name : undefined,
        monthSales: r.salesIn(id, r.current),
        totalSales: own.length,
        paysMe: up.leader === userId || up.manager === userId,
        paidTo: up.leader && up.leader !== userId ? db.users[up.leader]?.name : undefined,
        monthIncome: sum(got.filter((t) => monthOf(t.createdAt) === r.current)),
        totalIncome: sum(got),
      });
      walk(id, level + 1);
    }
  };
  walk(userId, 1);
  return out;
};

export const buildView = (db: DbSchema, userId: string, now = new Date()): { user: User; data: AppData } => {
  const r = replayOf(db, now);
  const sales = allSales(db);
  const stored = db.data[userId];
  const own = stored.transactions.map((t) => ({ ...t, status: tagOf(db, userId, t.offerId)?.frozen ? ('frozen' as const) : statusByAge(t.createdAt, t.offerId, now.getTime()) }));
  const network = networkTransactions(db, r, sales, userId, now.getTime());
  const transactions = [...own, ...network].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payouts = db.payouts.filter((p) => p.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const balance = balanceOf(transactions, payouts);
  const career = careerStatus(r, userId);
  // ссылку собираем заново: админ мог изменить адрес мини-аппа
  const savedOffers = stored.savedOffers.map((s) => {
    const offer = getOffer(s.offerId);
    const tag = tagOf(db, userId, s.offerId);
    return { ...s, tag, link: offer && tag ? tagLink(offer, tag.code) : null };
  });
  const seen = new Set(stored.seenAlerts);
  const alerts = bookingAlerts(db.bookings.filter((b) => b.promoterId === userId), now.getTime()).filter((a) => !seen.has(a));
  return {
    user: { ...db.users[userId], role: career.role, totalEarnings: balance.earned },
    data: { ...stored, savedOffers, transactions, payouts, balance, career, alerts, team: teamOf(db, r, sales, network, userId) },
  };
};

export interface BookingSplit {
  pool: number;
  platformTotal: number;
  lines: { id: string; title: string; percent: number; amount: number; to: string; received: boolean }[];
}

/** Куда ушли 15% с завершённой заявки, поимённо */
export const splitForBooking = (db: DbSchema, r: Replay, b: Booking): BookingSplit | null => {
  if (b.status !== 'done' || !b.completedAt || !b.finalAmount) return null;
  const month = monthOf(b.completedAt);
  const up = uplineOf(r, b.promoterId, month);
  const active = isActiveIn(r, b.promoterId, month);
  const friend = b.friendOf ? db.bookings.find((x) => x.number === b.friendOf) : undefined;
  const cashback = b.survey?.answers.visited === true;
  const s = splitSale(b.finalAmount, b.poolPercent ?? DEFAULT_POOL, { leader: !!up.leader && active, manager: !!up.manager && active, friend: !!friend, cashback });
  const name = (id?: string) => (id ? (db.users[id]?.name ?? '') : '');
  const wait = 'нет нормы продаж за месяц, у платформы';
  const later = 'доход с команды идёт с Лидера, у платформы';
  const to: Record<string, string> = {
    seller: b.promoterName,
    leader: !up.leader ? 'нет в цепочке, у платформы' : active ? name(up.leader) : wait,
    manager: !up.manager ? 'нет в цепочке, у платформы' : active ? name(up.manager) : wait,
    friend: friend ? friend.clientName : 'пришёл не от друга, у платформы',
    cashback: cashback ? b.clientName : 'визит не подтверждён, у платформы',
    platform: 'TinellHub',
    consultant: later,
    promoter: later,
  };
  return { ...s, lines: s.lines.map((l) => ({ ...l, to: to[l.id] })) };
};
