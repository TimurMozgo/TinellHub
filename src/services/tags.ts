import { hashString } from '@/lib/random';
import type { Booking, Offer, Tag, TagStatus, UserData } from '@/types';
import type { DbSchema } from './db';

/**
 * Личные метки: у каждой пары «промоутер + оффер» свой код. Он стоит в ссылке на мини-апп партнёра,
 * по нему видно, чей клиент пришёл и кому платить, и только его отключают за спам.
 */

export const TAG_STATUS_LABEL: Record<TagStatus, string> = { active: 'Активна', paused: 'Пауза', blocked: 'Заблокирована' };

const keyOf = (userId: string, offerId: string): string => `${userId}:${offerId}`;

export const tagOf = (db: DbSchema, userId: string, offerId: string): Tag | undefined => db.tags[keyOf(userId, offerId)];

/** Код только из латиницы, цифр и «_»: другие знаки Telegram в startapp не принимает */
export const makeTagCode = (userId: string, offer: Offer, taken: Set<string>): string => {
  let code = '';
  // Перебираем номер попытки, пока код не станет уникальным. На сервере вместо хэша должен быть случайный код
  for (let n = 0; !code || taken.has(code); n++) {
    code = `${offer.code.toLowerCase()}_${hashString(`${offer.id}#${userId}#${n}`).toString(36).padStart(7, '0')}`;
  }
  return code;
};

/** Метка выдаётся один раз: если убрать оффер и сохранить снова, код и статус останутся прежними */
export const issueTag = (db: DbSchema, userId: string, offer: Offer, now = new Date()): Tag => {
  const existing = tagOf(db, userId, offer.id);
  if (existing) return existing;
  const tag: Tag = {
    code: makeTagCode(userId, offer, new Set(Object.values(db.tags).map((t) => t.code))),
    userId,
    offerId: offer.id,
    status: 'active',
    frozen: false,
    warnings: 0,
    createdAt: now.toISOString(),
  };
  db.tags[keyOf(userId, offer.id)] = tag;
  return tag;
};

/** Метка принимает заявки. Пауза и блокировка закрывают приём, остальные метки работают */
export const tagAccepts = (tag?: Tag): boolean => !tag || tag.status === 'active';

export interface TagCounters {
  clicks: number;
  bookings: number;
  sales: number;
}

export const tagCounters = (tag: Tag, data: UserData | undefined, bookings: Booking[]): TagCounters => ({
  clicks: (data?.dailyStats ?? []).filter((d) => d.offerId === tag.offerId).reduce((a, d) => a + d.clicks, 0),
  bookings: bookings.filter((b) => b.promoterId === tag.userId && b.offerId === tag.offerId).length,
  sales: (data?.transactions ?? []).filter((t) => t.offerId === tag.offerId).length,
});
