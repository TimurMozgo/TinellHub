import { readDb } from '@/services/db';
import type { Offer, OfferCategory } from '@/types';
import { CATEGORIES, editedOffer, offerFromRow, OFFERS as BASE_OFFERS } from './config';

/**
 * Каталог: офферы из public/data.js (с правками админа поверх) плюс добавленные через форму.
 * И те и другие хранятся плоскими строками одного формата, поэтому их можно перенести в Google Sheets.
 */
export const allOffers = (): Offer[] => {
  const { offers, offerEdits } = readDb();
  return [...offers.map((r) => ({ ...offerFromRow(r), custom: true })), ...BASE_OFFERS.map((o) => editedOffer(o, offerEdits[o.id]))];
};

/** Оффер в том виде, в каком он записан в data.js */
export const baseOffer = (id: string): Offer | undefined => BASE_OFFERS.find((o) => o.id === id);

export const getOffer = (id: string): Offer | undefined => {
  const base = baseOffer(id);
  if (base) return editedOffer(base, readDb().offerEdits[id]);
  const row = readDb().offers.find((r) => r.id === id);
  return row && { ...offerFromRow(row), custom: true };
};

/** Только категории, в которых есть офферы */
export const usedCategories = (offers: Offer[]): OfferCategory[] => CATEGORIES.filter((c) => offers.some((o) => o.category === c));
