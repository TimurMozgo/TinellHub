import { getOffer } from '@/data/offers';
import { roleIndex } from '@/data/ranks';
import type { Booking, Payout, Tag, TagStatus, User } from '@/types';
import type { DbSchema } from './db';
import { allSales, networkTransactions, promotersOf, replayOf, splitForBooking, type BookingSplit } from './ledger';
import { needsReview } from './survey';
import { tagCounters, type TagCounters } from './tags';

/** Экраны админа. Считаются одинаково в браузере и в функции Supabase */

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

export const summaryView = (db: DbSchema): AdminSummary => {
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
};

export const bookingsView = (db: DbSchema): { booking: Booking; split: BookingSplit | null }[] => {
  const r = replayOf(db);
  return db.bookings.map((booking) => ({ booking, split: splitForBooking(db, r, booking) }));
};

export const payoutsView = (db: DbSchema): (Payout & { hasFrozen: boolean })[] => {
  const frozen = new Set(Object.values(db.tags).filter((t) => t.frozen).map((t) => t.userId));
  return db.payouts.map((p) => ({ ...p, hasFrozen: frozen.has(p.userId) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const tagsView = (db: DbSchema): TagRow[] => {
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
};

export const promotersView = (db: DbSchema): PromoterRow[] => {
  const r = replayOf(db);
  return promotersOf(db)
    .map((u) => ({
      user: { ...u, role: r.roleIn(u.id, r.current) },
      monthSales: r.salesIn(u.id, r.current),
      teamSize: r.children(u.id).length,
      mentorName: u.mentorId ? db.users[u.mentorId]?.name : undefined,
    }))
    .sort((a, b) => roleIndex(b.user.role) - roleIndex(a.user.role) || b.monthSales - a.monthSales);
};
