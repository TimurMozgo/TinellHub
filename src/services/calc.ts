import { sharePercent } from '@/data/config';
import type { Offer } from '@/types';
import { shareAmount } from './commission';

/** Процент промоутера с этого оффера за личную продажу */
export const sellerPercent = (offer: Offer): number => sharePercent('seller', offer.commissionPercent);

/** Комиссия промоутера за личную продажу */
export const commissionFor = (offer: Offer, check = offer.price, poolPercent = offer.commissionPercent): number => shareAmount(check, poolPercent, 'seller');

/** Проценты промоутера по каталогу: «5%» или «5–10%», если комиссии у офферов разные */
export const sellerRange = (offers: Offer[]): string => {
  const list = offers.filter((o) => o.isActive).map(sellerPercent);
  if (!list.length) return '0%';
  const [min, max] = [Math.min(...list), Math.max(...list)].map((n) => n.toLocaleString('ru-RU'));
  return min === max ? `${min}%` : `${min}–${max}%`;
};

/** Доля предоплаты от суммы услуги */
export const PREPAY_RATE = 0.3;

export const prepaymentFor = (total: number): number => Math.max(50, Math.round((total * PREPAY_RATE) / 50) * 50);
