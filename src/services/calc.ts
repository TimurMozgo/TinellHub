import { DEFAULT_POOL, sharePercent } from '@/data/config';
import type { Offer } from '@/types';
import { shareAmount } from './commission';

/** Процент промоутера с этого оффера за личную продажу */
export const sellerPercent = (offer: Offer): number => sharePercent('seller', offer.commissionPercent);

/** Комиссия промоутера за личную продажу */
export const commissionFor = (offer: Offer, check = offer.price, poolPercent = offer.commissionPercent): number => shareAmount(check, poolPercent, 'seller');

/** Проценты промоутера по каталогу: «5%» или «5–10%», если комиссии у офферов разные. В пустом каталоге — базовая ставка */
export const sellerRange = (offers: Offer[]): string => {
  const list = offers.filter((o) => o.isActive).map(sellerPercent);
  if (!list.length) list.push(sharePercent('seller', DEFAULT_POOL));
  const [min, max] = [Math.min(...list), Math.max(...list)].map((n) => n.toLocaleString('ru-RU'));
  return min === max ? `${min}%` : `${min}–${max}%`;
};
