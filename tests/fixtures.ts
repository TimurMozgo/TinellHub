import { getOffer } from '@/data/offers';
import { uid } from '@/lib/random';
import { commissionFor } from '@/services/calc';
import type { DbSchema } from '@/services/db';
import { issueTag } from '@/services/tags';
import { emptyUserData, makeSavedOffer } from '@/services/userData';
import type { Booking, Transaction } from '@/types';

/** Продажи: два месяца назад, в прошлом и в этом месяце */
type Person = { id: string; mentorId?: string; sales: [number, number, number]; offers: string[] };

const branch = (lead: string): Person[] => [
  { id: lead, mentorId: 'oleg', sales: [6, 7, 4], offers: ['fitness'] },
  ...[1, 2, 3].map((i): Person => ({ id: `${lead}${i}`, mentorId: lead, sales: [3, 4, 3], offers: ['quad'] })),
];

/** Менеджер oleg, под ним Лидер timur и ещё две ветки. У sveta 2 продажи из 3 */
const PEOPLE: Person[] = [
  { id: 'oleg', sales: [4, 5, 3], offers: ['fitness'] },
  { id: 'timur', mentorId: 'oleg', sales: [4, 6, 4], offers: ['barber', 'quad', 'fitness'] },
  { id: 'vanya', mentorId: 'timur', sales: [0, 4, 4], offers: ['barber', 'quad'] },
  { id: 'marina', mentorId: 'timur', sales: [0, 5, 3], offers: ['quad'] },
  { id: 'denis', mentorId: 'timur', sales: [0, 3, 3], offers: ['quad', 'barber'] },
  { id: 'sveta', mentorId: 'timur', sales: [0, 0, 2], offers: ['barber'] },
  { id: 'kostya', mentorId: 'vanya', sales: [0, 0, 3], offers: ['quad'] },
  ...branch('anya'),
  ...branch('igor'),
];

const salesOf = (p: Person, now: Date): Transaction[] =>
  p.sales.flatMap((count, k) => {
    const from = new Date(now.getFullYear(), now.getMonth() - (2 - k), 1).getTime();
    const to = Math.min(new Date(now.getFullYear(), now.getMonth() - (1 - k), 1).getTime(), now.getTime()) - 60_000;
    return Array.from({ length: count }, (_, i): Transaction => {
      const offer = getOffer(p.offers[i % p.offers.length])!;
      const check = offer.price + i * 100;
      return {
        id: `tx_${p.id}_${k}_${i}`,
        kind: 'sale',
        offerId: offer.id,
        offerTitle: offer.title,
        amount: commissionFor(offer, check),
        check,
        poolPercent: offer.commissionPercent,
        status: 'available',
        createdAt: new Date(from + ((to - from) * (i + 0.5)) / count).toISOString(),
      };
    });
  });

const booking = (p: Partial<Booking>, now: Date): Booking => ({
  id: uid('bk_'),
  number: 'TH-1000',
  offerId: 'quad',
  offerTitle: 'Квадроциклы',
  promoterId: 'timur',
  promoterName: 'timur',
  clientName: 'Клиент',
  clientPhone: '',
  visitAt: now.toISOString(),
  total: 3000,
  prepayment: 900,
  poolPercent: 15,
  status: 'waiting',
  createdAt: now.toISOString(),
  ...p,
});

/** Структура промоутеров с тремя месяцами продаж, метками и заявками */
export const buildTeamDb = (now: Date): DbSchema => {
  const db: DbSchema = { version: 4, users: {}, data: {}, bookings: [], payouts: [], offers: [], offerEdits: {}, tags: {} };
  const joined = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  PEOPLE.forEach((p) => {
    db.users[p.id] = { id: p.id, kind: 'promoter', name: p.id, role: 'promoter', totalEarnings: 0, referralCode: p.id.toUpperCase(), mentorId: p.mentorId, createdAt: joined.toISOString() };
    db.data[p.id] = { ...emptyUserData(), savedOffers: p.offers.map(makeSavedOffer), transactions: salesOf(p, now) };
    p.offers.forEach((id) => issueTag(db, p.id, getOffer(id)!, joined));
  });
  const done = { status: 'done' as const, completedAt: now.toISOString() };
  const survey = { answers: { visited: true }, answeredAt: now.toISOString(), finished: true };
  db.bookings = [
    booking({}, now),
    booking({ ...done, number: 'TH-1001', finalAmount: 3333, survey }, now),
    booking({ ...done, number: 'TH-1002', finalAmount: 2950, survey, friendOf: 'TH-1001' }, now),
    booking({ ...done, number: 'TH-1003', finalAmount: 1777, promoterId: 'sveta' }, now),
    booking({ ...done, number: 'TH-1004', finalAmount: 5000, promoterId: 'anya1' }, now),
  ];
  return db;
};
