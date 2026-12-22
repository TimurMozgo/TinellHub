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

/**
 * Персональная ссылка промоутера на мини-апку оффера: клиент, открывший её, закрепляется за промоутером.
 * Идентификатор промоутера зашит в ссылку (startapp для Telegram, utm_content для внешнего лендинга) —
 * никаких кодов клиенту вводить не нужно.
 */
export const refLinkFor = (referralCode: string, offer: Offer): string => {
  if (!offer.link) return `https://t.me/TinelHubBot?startapp=${referralCode}_${offer.code.toLowerCase()}`;
  const utm = new URLSearchParams({
    utm_source: 'tinelhub',
    utm_medium: 'promoter',
    utm_campaign: offer.code.toLowerCase(),
    utm_content: referralCode,
  });
  return `${offer.link}${offer.link.includes('?') ? '&' : '?'}${utm.toString()}`;
};

/** Тот же экран записи внутри приложения (для демо без Telegram) */
/** Ссылка, которую довольный клиент отправляет другу: другу-рекомендателю идёт его доля */
export const friendLinkFor = (referralCode: string, offer: Offer, bookingNumber: string): string =>
  `https://t.me/TinelHubBot?startapp=${referralCode}_${offer.code.toLowerCase()}_f${bookingNumber.replace(/\D/g, '')}`;

export const bookingPathFor = (referralCode: string, offer: Offer): string =>
  `/b/${referralCode}/${offer.code.toLowerCase()}`;

/** Доля предоплаты от суммы услуги */
export const PREPAY_RATE = 0.3;

export const prepaymentFor = (total: number): number => Math.max(50, Math.round((total * PREPAY_RATE) / 50) * 50);

/** Ссылка-приглашение в команду: новый участник, вошедший по ней через Telegram, закрепляется за вами */
export const inviteLinkFor = (referralCode: string): string => `https://t.me/TinelHubBot?startapp=ref_${referralCode}`;
