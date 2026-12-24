import type { Sql, TransactionSql } from 'postgres';
import type { OfferRow } from '@/data/config';
import { setServerDb, type DbSchema } from '@/services/db';
import { emptyUserData } from '@/services/userData';
import type { Booking, Payout, Tag, User } from '@/types';

export type Db = Sql | TransactionSql;
type Row = Record<string, any>;

const iso = (d: Date | null): string | undefined => d?.toISOString();
const num = (v: string | null): number | undefined => (v === null ? undefined : Number(v));

export const toUser = (r: Row): User => ({
  id: r.id,
  kind: 'promoter',
  name: r.name,
  role: 'promoter',
  totalEarnings: 0,
  referralCode: r.referral_code,
  mentorId: r.mentor_id ?? undefined,
  telegramId: Number(r.telegram_id),
  telegramUsername: r.telegram_username ?? undefined,
  photoUrl: r.photo_url ?? undefined,
  createdAt: iso(r.created_at)!,
});

export const toOfferRow = (r: Row): OfferRow => ({
  id: r.id,
  title: r.title,
  category: r.category,
  description: r.description,
  terms: r.terms,
  visitPhrase: r.visit_phrase ?? undefined,
  priceUah: Number(r.price_uah),
  commissionPercent: Number(r.commission_percent),
  imageUrl: r.image_url ?? '',
  link: r.link,
  code: r.code,
  geo: r.geo,
  holdDays: r.hold_days,
  payoutType: r.payout_type,
  isActive: r.is_active,
});

export const toTag = (r: Row): Tag => ({
  code: r.code,
  userId: r.promoter_id,
  offerId: r.offer_id,
  status: r.status,
  frozen: r.frozen,
  warnings: r.warnings,
  reason: r.reason ?? undefined,
  createdAt: iso(r.created_at)!,
  updatedAt: iso(r.updated_at),
});

export const toBooking = (r: Row): Booking => ({
  id: r.id,
  number: r.number,
  offerId: r.offer_id,
  offerTitle: r.offer_title,
  promoterId: r.promoter_id,
  promoterName: r.promoter_name ?? '',
  tagCode: r.tag_code,
  clientName: r.client_name,
  clientPhone: r.client_phone,
  comment: r.comment ?? undefined,
  visitAt: iso(r.visit_at)!,
  total: Number(r.total),
  prepayment: Number(r.prepayment),
  finalAmount: num(r.final_amount),
  status: r.status,
  poolPercent: Number(r.pool_percent),
  commission: num(r.commission),
  createdAt: iso(r.created_at)!,
  confirmedAt: iso(r.confirmed_at),
  completedAt: iso(r.completed_at),
  survey: r.survey ?? undefined,
  reviewedAt: iso(r.reviewed_at),
});

export const toPayout = (r: Row): Payout => ({
  id: r.id,
  number: r.number,
  userId: r.promoter_id,
  userName: r.user_name ?? '',
  amount: Number(r.amount),
  method: r.method,
  requisites: r.requisites,
  status: r.status,
  reason: r.reason ?? undefined,
  createdAt: iso(r.created_at)!,
  updatedAt: iso(r.updated_at)!,
});

/**
 * Собирает базу в том виде, с которым работают расчёты в src/services.
 * Люди и продажи нужны все: от них зависят ранги и доход команды. Заявки с контактами клиентов, метки, выплаты
 * и клики — только одного промоутера, если он указан.
 */
export const loadDb = async (sql: Db, promoterId?: string): Promise<DbSchema> => {
  const mine = promoterId ? sql`p.id = ${promoterId}` : sql`true`;
  const [people, offers, sales, tags, bookings, payouts, clicks] = await Promise.all([
    sql`select * from public.promoters order by created_at, id`,
    // картинки в расчётах не нужны, а весят больше всего остального
    sql`select id, title, category, description, terms, visit_phrase, price_uah, commission_percent, link, code, geo, hold_days, payout_type, is_active
        from public.offers order by created_at desc`,
    sql`select id, number, promoter_id, offer_id, offer_title, commission, final_amount, pool_percent, completed_at
        from public.bookings where status = 'done' order by completed_at desc`,
    sql`select t.* from public.tags t join public.promoters p on p.id = t.promoter_id where ${mine}`,
    sql`select b.*, p.name as promoter_name from public.bookings b join public.promoters p on p.id = b.promoter_id where ${mine} order by b.created_at desc`,
    sql`select o.*, p.name as user_name from public.payouts o join public.promoters p on p.id = o.promoter_id where ${mine}`,
    sql`select t.promoter_id, t.offer_id, to_char(e.created_at at time zone 'Europe/Kyiv', 'YYYY-MM-DD') as date, count(*)::int as clicks
        from public.events e join public.tags t on t.code = e.tag_code join public.promoters p on p.id = t.promoter_id
        where e.type = 'open' and ${mine} group by 1, 2, 3`,
  ]);

  const db: DbSchema = { version: 4, users: {}, data: {}, bookings: bookings.map(toBooking), payouts: payouts.map(toPayout), offers: offers.map(toOfferRow), offerEdits: {}, tags: {} };
  for (const p of people) {
    db.users[p.id] = toUser(p);
    db.data[p.id] = { ...emptyUserData(), settings: p.settings, seenAlerts: p.seen_alerts, tourDone: p.tour_done };
  }
  for (const s of sales)
    db.data[s.promoter_id].transactions.push({
      id: `tx_${s.id}`,
      kind: 'sale',
      offerId: s.offer_id,
      offerTitle: s.offer_title,
      amount: Number(s.commission),
      check: Number(s.final_amount),
      poolPercent: Number(s.pool_percent),
      status: 'pending',
      createdAt: iso(s.completed_at)!,
      bookingNumber: s.number,
    });
  for (const c of clicks) db.data[c.promoter_id].dailyStats.push({ date: c.date, offerId: c.offer_id, clicks: c.clicks });
  for (const t of tags) {
    db.tags[`${t.promoter_id}:${t.offer_id}`] = toTag(t);
    if (!t.saved_at) continue;
    const { transactions, dailyStats, savedOffers } = db.data[t.promoter_id];
    const own = transactions.filter((x) => x.offerId === t.offer_id);
    savedOffers.push({
      offerId: t.offer_id,
      savedAt: iso(t.saved_at)!,
      clicks: dailyStats.filter((d) => d.offerId === t.offer_id).reduce((a, d) => a + d.clicks, 0),
      conversions: own.length,
      earned: own.reduce((a, x) => a + Math.round(x.amount * 100), 0) / 100,
    });
  }
  Object.values(db.data).forEach((d) => d.savedOffers.sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  return db;
};

/** Расчёт по загруженной базе. Внутри нельзя ждать: каталог общий для всех запросов, между ожиданиями его может подменить соседний */
export const compute = <T>(db: DbSchema, fn: (db: DbSchema) => T): T => fn(setServerDb(db));
