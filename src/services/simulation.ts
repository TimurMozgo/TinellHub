import { getOffer } from '@/data/offers';
import { toYmd } from '@/lib/date';
import { poisson } from '@/lib/random';
import type { Booking, Tag, User, UserData } from '@/types';
import { makeClientBooking, trafficProfile, visitTime } from './seed';
import { tagAccepts } from './tags';

export interface SyncResult {
  data: UserData;
  newClicks: number;
  /** Новые заявки клиентов, пришедшие по ссылкам промоутера */
  newBookings: Booking[];
}

const HOUR = 3_600_000;

/**
 * Мок-трекинг: начисляет переходы по ссылкам промоутера за время, прошедшее с последней синхронизации,
 * и создаёт заявки клиентов со статусом «Ожидание». Комиссия появляется только когда партнёр
 * отметит «Клиент приехал, доплатил». По метке на паузе или в блокировке ничего не приходит. В реальном бэкенде переходы и заявки пишет сама мини-апка оффера.
 */
export const simulateActivity = (user: User, data: UserData, existing: Booking[], tagFor: (offerId: string) => Tag | undefined, minHours = 0): SyncResult => {
  const now = Date.now();
  const elapsedH = Math.min(72, Math.max(minHours, (now - new Date(data.lastSyncAt).getTime()) / HOUR));
  const today = toYmd(new Date(now));
  let newClicks = 0;
  const newBookings: Booking[] = [];
  const dailyStats = [...data.dailyStats];

  const savedOffers = data.savedOffers.map((so) => {
    const offer = getOffer(so.offerId);
    const tag = tagFor(so.offerId);
    if (!offer || !offer.isActive || !tagAccepts(tag)) return so;
    const { clicksPerDay, cr } = trafficProfile(user.id, so.offerId);
    const clicks = poisson((clicksPerDay / 24) * elapsedH, Math.random);
    // не больше двух новых заявок по офферу за одну синхронизацию
    const leads = Math.min(2, clicks, poisson(clicks * cr * 1.6, Math.random));
    if (clicks === 0) return so;
    for (let i = 0; i < leads; i++) {
      const createdAt = new Date(now - Math.random() * Math.min(elapsedH, 6) * HOUR);
      newBookings.push(
        makeClientBooking({
          user,
          offerId: offer.id,
          tagCode: tag?.code,
          existing: [...existing, ...newBookings],
          rnd: Math.random,
          createdAt,
          visitAt: visitTime(Math.floor(Math.random() * 4), Math.random, new Date(now)),
        }),
      );
    }
    const idx = dailyStats.findIndex((d) => d.date === today && d.offerId === so.offerId);
    if (idx >= 0) {
      const d = dailyStats[idx];
      dailyStats[idx] = { ...d, clicks: d.clicks + clicks };
    } else {
      dailyStats.push({ date: today, offerId: so.offerId, clicks });
    }
    newClicks += clicks;
    return { ...so, clicks: so.clicks + clicks };
  });

  return {
    data: { ...data, savedOffers, dailyStats, lastSyncAt: new Date(now).toISOString() },
    newClicks,
    newBookings,
  };
};
