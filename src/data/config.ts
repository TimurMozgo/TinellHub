import type { CareerLevel, CommissionShare, Offer, OfferCategory, PayoutType, Role, ShareId } from '@/types';

/**
 * Данные приложения приходят из public/data.js (window.TINEL_DATA), который лежит рядом с index.html.
 * Его можно править без пересборки. Здесь данные проверяются и приводятся к типам:
 * числа и булевы значения принимаются и строками, чтобы офферы можно было выгружать из Google Sheets как есть.
 */

/** Строка оффера в data.js / Google Sheets: плоский объект, одно поле — одна колонка */
export interface OfferRow {
  id: string;
  title: string;
  visitPhrase?: string;
  category: string;
  description?: string;
  terms?: string;
  priceUah: number | string;
  commissionPercent?: number | string;
  imageUrl?: string;
  link?: string;
  code?: string;
  geo?: string;
  holdDays?: number | string;
  payoutType?: string;
  isActive?: boolean | string;
}

/** Что админ может поменять у оффера из data.js */
export type OfferEdit = Partial<Pick<OfferRow, 'title' | 'description' | 'priceUah' | 'commissionPercent' | 'link' | 'imageUrl' | 'isActive'>>;

export interface SurveyQuestion {
  id: string;
  text: string;
  short: string;
  required: boolean;
}

/** Месячный план для удержания ранга */
export interface KeepPlan {
  ownSales: number;
  team: number;
  newcomers: number;
}

interface RawData {
  currency?: { code?: string; symbol?: string };
  commissionGrid?: { shares?: Partial<CommissionShare>[] };
  careerRules?: {
    salesPerMonth?: number | string;
    teamSize?: number | string;
    graceMonths?: number | string;
    keep?: Partial<Record<'leader' | 'manager', Partial<Record<keyof KeepPlan, number | string>>>>;
  };
  payouts?: { minAmount?: number | string; businessDays?: number | string };
  survey?: { delayHours?: number | string; questions?: Partial<SurveyQuestion>[] };
  hubApp?: string;
  server?: { url?: string };
  linkRules?: { ban?: string[]; steps?: { title?: string; text?: string }[] };
  careerLevels?: Partial<CareerLevel>[];
  offers?: OfferRow[];
}

declare global {
  interface Window {
    TINEL_DATA?: RawData;
  }
}

export const DATA_LOADED = typeof window !== 'undefined' && !!window.TINEL_DATA;
const raw: RawData = (typeof window !== 'undefined' && window.TINEL_DATA) || {};

const toNum = (v: unknown, fallback = 0): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/\s/g, '').replace(',', '.').replace('%', ''));
    if (Number.isFinite(n) && v.trim() !== '') return n;
  }
  return fallback;
};

const toBool = (v: unknown, fallback = true): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (['true', '1', 'да', 'yes', 'y', '+'].includes(s)) return true;
    if (['false', '0', 'нет', 'no', 'n', '-', ''].includes(s)) return s === '' ? fallback : false;
  }
  return fallback;
};

const str = (v: unknown, fallback = ''): string => (v === undefined || v === null ? fallback : String(v).trim());

export const CURRENCY = {
  code: str(raw.currency?.code, 'UAH'),
  symbol: str(raw.currency?.symbol, 'грн'),
};

export const CAREER_LEVELS: CareerLevel[] = (raw.careerLevels ?? []).map((l, i) => ({
  id: str(l.id, `level${i + 1}`) as Role,
  title: str(l.title, `Уровень ${i + 1}`),
  slogan: str(l.slogan),
  percentLabel: str(l.percentLabel),
  tips: (l.tips ?? []).map((x) => str(x)).filter(Boolean),
  benefits: (l.benefits ?? []).map((x) => str(x)).filter(Boolean),
}));

const keepPlan = (role: 'leader' | 'manager', d: KeepPlan): KeepPlan => {
  const k = raw.careerRules?.keep?.[role];
  return { ownSales: toNum(k?.ownSales, d.ownSales), team: toNum(k?.team, d.team), newcomers: toNum(k?.newcomers, d.newcomers) };
};

export const CAREER_RULES = {
  salesPerMonth: Math.max(1, toNum(raw.careerRules?.salesPerMonth, 3)),
  teamSize: Math.max(1, toNum(raw.careerRules?.teamSize, 3)),
  graceMonths: Math.max(1, toNum(raw.careerRules?.graceMonths, 2)),
  keep: {
    leader: keepPlan('leader', { ownSales: 3, team: 3, newcomers: 1 }),
    manager: keepPlan('manager', { ownSales: 5, team: 3, newcomers: 3 }),
  },
};

export const PAYOUT_RULES = {
  minAmount: toNum(raw.payouts?.minAmount, 500),
  businessDays: toNum(raw.payouts?.businessDays, 3),
};

/** Адрес мини-аппа самого хаба для приглашений в команду. Пусто — ссылку-приглашение не показываем */
export const HUB_APP = str(raw.hubApp);

/** Проект Supabase, https://….supabase.co. Пусто — хаб работает без сервера, всё хранится в браузере */
export const SERVER_URL = str(raw.server?.url).replace(/\/+$/, '');
export const HUB_FUNCTION = SERVER_URL && `${SERVER_URL}/functions/v1/hub`;

/** Правила работы со ссылками: что запрещено и что будет за нарушение */
export const LINK_RULES = {
  ban: (raw.linkRules?.ban ?? []).map((x) => str(x)).filter(Boolean),
  steps: (raw.linkRules?.steps ?? []).map((s) => ({ title: str(s.title), text: str(s.text) })).filter((s) => s.title),
};

export const SURVEY = {
  delayHours: toNum(raw.survey?.delayHours, 3),
  questions: (raw.survey?.questions ?? []).map(
    (q, i): SurveyQuestion => ({ id: str(q.id, `q${i}`), text: str(q.text), short: str(q.short, str(q.text)), required: toBool(q.required, false) }),
  ),
};

const SHARE_IDS: ShareId[] = ['platform', 'manager', 'leader', 'consultant', 'promoter', 'seller', 'friend', 'cashback'];

export const SHARES: CommissionShare[] = (raw.commissionGrid?.shares ?? []).map((s) => ({
  id: str(s.id) as ShareId,
  title: str(s.title),
  weight: toNum(s.weight),
  note: str(s.note),
  paid: toBool(s.paid, true),
}));

export const TOTAL_WEIGHT = SHARES.reduce((a, s) => a + s.weight, 0);

/** Комиссия по умолчанию, если у оффера её не указали */
export const DEFAULT_POOL = 15;

/** Процент участника от цены при такой комиссии оффера: 5 долей из 15 при 30% = 10% */
export const sharePercent = (id: ShareId, poolPercent: number): number =>
  TOTAL_WEIGHT ? Math.round(((SHARES.find((s) => s.id === id)?.weight ?? 0) / TOTAL_WEIGHT) * poolPercent * 100) / 100 : 0;

/** Ошибка в сетке комиссий или рангах: с ней приложение не запускается, чтобы не считать деньги неверно */
export const configError = (): string | null => {
  if (SERVER_URL && !/^https?:\/\/[^/]+$/.test(SERVER_URL)) return 'Адрес сервера (server.url) должен быть вида https://xxxx.supabase.co.';
  if (SHARES.length !== SHARE_IDS.length || !SHARE_IDS.every((id) => SHARES.some((s) => s.id === id)))
    return `В сетке комиссий должны быть доли: ${SHARE_IDS.join(', ')}.`;
  if (SHARES.some((s) => s.weight < 0) || TOTAL_WEIGHT <= 0) return 'Веса в сетке комиссий не могут быть отрицательными, и хотя бы один должен быть больше нуля.';
  const bad = OFFERS.find((o) => !(o.commissionPercent > 0 && o.commissionPercent <= 100) || !(o.price > 0));
  if (bad) return `Проверьте цену и комиссию оффера «${bad.title}».`;
  const roles = ['promoter', 'consultant', 'leader', 'manager'];
  if (CAREER_LEVELS.map((l) => l.id).join() !== roles.join()) return `Ранги должны идти в порядке: ${roles.join(', ')}.`;
  return null;
};

const CATEGORY_LIST: OfferCategory[] = ['Активный отдых', 'Красота', 'Авто', 'Спорт', 'Здоровье', 'Образование', 'Мероприятия', 'Другое'];

export const offerFromRow = (r: OfferRow): Offer => {
  const id = str(r.id);
  return {
    id,
    title: str(r.title, id),
    category: (CATEGORY_LIST.includes(str(r.category) as OfferCategory) ? str(r.category) : 'Другое') as OfferCategory,
    description: str(r.description),
    terms: str(r.terms),
    price: toNum(r.priceUah),
    commissionPercent: toNum(r.commissionPercent, DEFAULT_POOL),
    imageUrl: str(r.imageUrl) || undefined,
    visitPhrase: str(r.visitPhrase, `«${str(r.title, id)}»`),
    link: str(r.link) || undefined,
    code: (str(r.code) || id).replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
    geo: str(r.geo),
    holdDays: toNum(r.holdDays, 3),
    payoutType: (str(r.payoutType) === 'lead' ? 'lead' : 'sale') as PayoutType,
    isActive: toBool(r.isActive, true),
  };
};

const RAW_OFFERS = (raw.offers ?? []).filter((r) => r && str(r.id));

export const OFFERS: Offer[] = RAW_OFFERS.map(offerFromRow);

/** Оффер из data.js с правками админа. С новым названием старая фраза для опроса не подходит, берём само название */
export const editedOffer = (base: Offer, edit?: OfferEdit): Offer => {
  const row = edit && RAW_OFFERS.find((r) => str(r.id) === base.id);
  return row ? { ...offerFromRow({ ...row, ...edit, ...(edit.title ? { visitPhrase: undefined } : {}) }), edited: true } : base;
};

/** Категории: базовый список плюс любые новые из data.js */
export const CATEGORIES: OfferCategory[] = CATEGORY_LIST;
