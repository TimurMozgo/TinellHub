import { getOffer } from '@/data/offers';
import { daysAgo, startOfMonth, toYmd } from '@/lib/date';
import { formatShortDay } from '@/lib/format';
import type { ChartPoint, DashboardKpi, OfferStatsRow, Period, Transaction, UserData } from '@/types';

export const computeKpi = (data: UserData, offerId?: string): DashboardKpi => {
  const tx = data.transactions.filter((t) => t.status !== 'waiting' && (!offerId || (t.offerId === offerId && t.kind === 'sale')));
  const stats = offerId ? data.dailyStats.filter((s) => s.offerId === offerId) : data.dailyStats;
  const monthStart = startOfMonth();
  const prevStart = startOfMonth(new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1));
  const totalEarnings = tx.reduce((s, t) => s + t.amount, 0);
  // доход, который ещё ждёт нормы продаж, в заработок не входит
  const monthEarnings = tx.filter((t) => new Date(t.createdAt) >= monthStart).reduce((s, t) => s + t.amount, 0);
  const prevMonthEarnings = tx
    .filter((t) => {
      const d = new Date(t.createdAt);
      return d >= prevStart && d < monthStart;
    })
    .reduce((s, t) => s + t.amount, 0);
  const clicks = stats.reduce((s, x) => s + x.clicks, 0);
  const own = tx.filter((t) => t.kind === 'sale');
  const conversions = own.length;
  return {
    totalEarnings,
    monthEarnings,
    prevMonthEarnings,
    conversions,
    clicks,
    cr: clicks ? (conversions / clicks) * 100 : 0,
    avgCommission: conversions ? own.reduce((s, t) => s + t.amount, 0) / conversions : 0,
  };
};

const periodDays = (data: UserData, period: Period): number => {
  if (period === '7d') return 6;
  if (period === '30d') return 29;
  const first = data.dailyStats.reduce<string | null>((m, s) => (!m || s.date < m ? s.date : m), null);
  if (!first) return 29;
  const [y, mo, d] = first.split('-').map(Number);
  const days = Math.ceil((Date.now() - new Date(y, mo - 1, d).getTime()) / 86_400_000);
  return Math.max(29, days);
};

export const chartSeries = (data: UserData, period: Period, offerId?: string): ChartPoint[] => {
  const days = periodDays(data, period);
  const map = new Map<string, ChartPoint>();
  for (let i = days; i >= 0; i--) {
    const ymd = toYmd(daysAgo(i));
    map.set(ymd, { date: ymd, label: formatShortDay(ymd), earned: 0, conversions: 0, clicks: 0 });
  }
  for (const s of data.dailyStats) {
    if (offerId && s.offerId !== offerId) continue;
    const p = map.get(s.date);
    if (p) {
      p.clicks += s.clicks;
    }
  }
  for (const t of data.transactions) {
    if (t.status === 'waiting' || (offerId && (t.offerId !== offerId || t.kind !== 'sale'))) continue;
    const p = map.get(toYmd(new Date(t.createdAt)));
    if (!p) continue;
    p.earned += t.amount;
    if (t.kind === 'sale') p.conversions += 1;
  }
  const points = [...map.values()];
  // Для «Всё время» агрегируем по неделям, чтобы график оставался читаемым
  if (period === 'all' && points.length > 45) {
    const weeks: ChartPoint[] = [];
    for (let i = 0; i < points.length; i += 7) {
      const chunk = points.slice(i, i + 7);
      weeks.push({
        date: chunk[0].date,
        label: chunk[0].label,
        earned: chunk.reduce((s, p) => s + p.earned, 0),
        conversions: chunk.reduce((s, p) => s + p.conversions, 0),
        clicks: chunk.reduce((s, p) => s + p.clicks, 0),
      });
    }
    return weeks;
  }
  return points;
};

export const offerRows = (data: UserData): OfferStatsRow[] => {
  const rows = new Map<string, OfferStatsRow>();
  const ensure = (offerId: string): OfferStatsRow | undefined => {
    const offer = getOffer(offerId);
    if (!offer) return undefined;
    let r = rows.get(offerId);
    if (!r) {
      r = { offerId, title: offer.title, clicks: 0, conversions: 0, earned: 0, cr: 0 };
      rows.set(offerId, r);
    }
    return r;
  };
  data.savedOffers.forEach((s) => ensure(s.offerId));
  for (const s of data.dailyStats) {
    const r = ensure(s.offerId);
    if (r) r.clicks += s.clicks;
  }
  for (const t of data.transactions) {
    if (t.kind !== 'sale') continue;
    const r = ensure(t.offerId);
    if (!r) continue;
    r.conversions += 1;
    r.earned += t.amount;
  }
  return [...rows.values()]
    .map((r) => ({ ...r, cr: r.clicks ? (r.conversions / r.clicks) * 100 : 0 }))
    .sort((a, b) => b.earned - a.earned);
};

export const filterTransactions = (tx: Transaction[], status: Transaction['status'] | 'all'): Transaction[] =>
  status === 'all' ? tx : tx.filter((t) => t.status === status);
