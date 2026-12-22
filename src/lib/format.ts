import { CURRENCY } from '@/data/config';

const num = new Intl.NumberFormat('ru-RU');
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });

const kop = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Копейки показываем только когда они есть */
export const formatMoney = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return `${Number.isInteger(r) ? num.format(r) : kop.format(r)}\u00A0${CURRENCY.symbol}`;
};
export const formatNumber = (v: number): string => num.format(Math.round(v));
export const formatCompact = (v: number): string => compact.format(v);
export const formatPercent = (v: number, digits = 1): string =>
  `${v.toLocaleString('ru-RU', { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`;

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (iso: string): string =>
  new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const formatShortDay = (ymd: string): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
};

export const formatRelative = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} ${plural(d, ['день', 'дня', 'дней'])} назад`;
  return formatDate(iso);
};

export const plural = (n: number, forms: [string, string, string]): string => {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
};

/** Реквизиты в списках: только последние цифры */
export const maskRequisites = (p: { method: 'card' | 'iban'; requisites: string }): string => `${p.method === 'card' ? 'карта' : 'IBAN'} •••• ${p.requisites.slice(-4)}`;
