import type { OfferEdit, OfferRow } from '@/data/config';
import { uid } from '@/lib/random';
import type { Offer } from '@/types';
import { appLinkError, normalizeLink } from './links';

/** Форма нового оффера: значения полей как их ввёл админ */
export interface OfferForm {
  title: string;
  /** Пусто — «Другое» у нового оффера, прежняя у существующего */
  category: string;
  description: string;
  priceUah: string;
  commissionPercent: string;
  link: string;
  imageUrl: string;
}

export type OfferErrors = Partial<Record<keyof OfferForm, string | null>>;

const MIN_PRICE = 100;
export const OFFER_IN_USE = 'По этому офферу есть заявки. Удалить его нельзя: пропадут продажи и деньги промоутеров. Снимите его с каталога';
export const MAX_CATEGORY = 30;

/** «красота » и «Красота» — одна категория: берём то написание, которое уже есть */
export const matchCategory = (v: string, known: string[]): string => {
  const s = v.trim().replace(/\s+/g, ' ');
  return known.find((c) => c.toLowerCase() === s.toLowerCase()) ?? s;
};

export const parseNumber = (v: string): number => (v.trim() ? Number(v.replace(/\s/g, '').replace(',', '.')) : NaN);

const isHttpUrl = (v: string): boolean => {
  try {
    return ['http:', 'https:'].includes(new URL(v.trim()).protocol);
  } catch {
    return false;
  }
};

const isImageSource = (v: string): boolean => /^data:image\/(jpeg|png|webp);base64,/.test(v) || isHttpUrl(v);

export const validateOffer = (f: OfferForm): OfferErrors => {
  const price = parseNumber(f.priceUah);
  const pct = parseNumber(f.commissionPercent);
  return {
    title: f.title.trim().length < 2 ? 'Укажите название' : null,
    category: f.category.trim().length > MAX_CATEGORY ? `Не длиннее ${MAX_CATEGORY} символов` : null,
    description: f.description.trim().length < 10 ? 'Опишите оффер хотя бы одним предложением' : null,
    priceUah: !Number.isInteger(price) || price < MIN_PRICE ? `Укажите цену целым числом, от ${MIN_PRICE} грн` : null,
    commissionPercent: !(pct > 0 && pct <= 100) ? 'Укажите процент от 1 до 100' : pct < 1 ? 'Минимум 1%' : null,
    link: appLinkError(f.link),
    imageUrl: f.imageUrl.trim() && !isImageSource(f.imageUrl.trim()) ? 'Ссылка на картинку должна начинаться с https://' : null,
  };
};

const makeCode = (offers: Offer[]): string => {
  const taken = new Set(offers.map((o) => o.code));
  let code = '';
  do {
    code = `P${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  } while (taken.has(code) || code.length < 6);
  return code;
};

/** Плоская строка оффера — тот же формат, что в data.js и будущей Google-таблице */
export const makeOfferRow = (f: OfferForm, offers: Offer[], prev?: OfferRow): OfferRow => ({
  terms: 'Комиссия начисляется после визита и полной оплаты клиентом.',
  geo: '',
  holdDays: 3,
  payoutType: 'sale',
  isActive: true,
  ...(prev ?? { id: uid('offer_'), code: makeCode(offers) }),
  title: f.title.trim(),
  category: f.category.trim() || prev?.category || 'Другое',
  description: f.description.trim(),
  priceUah: parseNumber(f.priceUah),
  commissionPercent: parseNumber(f.commissionPercent),
  link: normalizeLink(f.link),
  imageUrl: f.imageUrl.trim(),
});

/** Убирает из правок всё, что совпадает с data.js: так правки файла по остальным полям продолжают действовать */
export const diffFromBase = (edit: OfferEdit, base: Offer): OfferEdit | undefined => {
  const original: Required<OfferEdit> = {
    title: base.title,
    category: base.category,
    description: base.description,
    priceUah: base.price,
    commissionPercent: base.commissionPercent,
    link: base.link ?? '',
    imageUrl: base.imageUrl ?? '',
    isActive: base.isActive,
  };
  const changed = Object.entries(edit).filter(([k, v]) => v !== original[k as keyof OfferEdit]);
  return changed.length ? (Object.fromEntries(changed) as OfferEdit) : undefined;
};

/** Правка оффера из data.js по данным формы. Снятие с каталога форма не меняет */
export const editFromForm = (f: OfferForm, base: Offer, prev?: OfferEdit): OfferEdit | undefined =>
  diffFromBase(
    {
      title: f.title.trim(),
      category: f.category.trim() || base.category,
      description: f.description.trim(),
      priceUah: parseNumber(f.priceUah),
      commissionPercent: parseNumber(f.commissionPercent),
      link: normalizeLink(f.link),
      imageUrl: f.imageUrl.trim(),
      isActive: prev?.isActive ?? base.isActive,
    },
    base,
  );
