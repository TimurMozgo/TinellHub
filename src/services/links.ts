import { HUB_APP } from '@/data/config';
import type { Offer } from '@/types';

const TELEGRAM_HOSTS = ['t.me', 'telegram.me'];

const parse = (v: string): URL | null => {
  try {
    const url = new URL(v);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

/** «t.me/бот/app» можно вставлять без https:// */
export const normalizeLink = (v: string): string => {
  const s = v.trim();
  return /^(t|telegram)\.me\//i.test(s) ? `https://${s}` : s;
};

export const isTelegramLink = (v: string): boolean => TELEGRAM_HOSTS.includes(parse(normalizeLink(v))?.hostname ?? '');

/** Что не так со ссылкой на мини-апп. Пустая допустима: партнёра можно подключить позже */
export const appLinkError = (v: string): string | null => {
  if (!v.trim()) return null;
  const url = parse(normalizeLink(v));
  if (!url) return 'Ссылка должна начинаться с https:// или t.me/';
  if (TELEGRAM_HOSTS.includes(url.hostname) && !/^\/[A-Za-z]\w{3,31}(\/\w+)?\/?$/.test(url.pathname)) return 'Нужен адрес вида t.me/имя_бота/app';
  return null;
};

const withStartApp = (base: string, code: string): string | null => {
  const url = parse(normalizeLink(base));
  if (!url || appLinkError(base)) return null;
  url.protocol = 'https:';
  // ?start= открыл бы чат с ботом, а не мини-апп
  ['start', 'startgroup', 'startattach', 'startapp'].forEach((p) => url.searchParams.delete(p));
  url.searchParams.set('startapp', code);
  return url.toString();
};

/**
 * Личная ссылка промоутера на мини-апп партнёра: t.me/бот/app?startapp=<код метки>.
 * У обычного сайта код идёт в utm_content. null — адрес мини-аппа у оффера ещё не указан.
 */
export const tagLink = (offer: Offer, code: string): string | null => {
  if (!offer.link) return null;
  if (isTelegramLink(offer.link)) return withStartApp(offer.link, code);
  const url = parse(offer.link);
  if (!url) return null;
  Object.entries({ utm_source: 'tinellhub', utm_medium: 'promoter', utm_campaign: offer.code.toLowerCase(), utm_content: code }).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
};

/** Ссылка-приглашение в команду. null — в data.js не указан адрес мини-аппа хаба */
export const inviteLinkFor = (referralCode: string, hubApp = HUB_APP): string | null =>
  hubApp && isTelegramLink(hubApp) ? withStartApp(hubApp, `ref_${referralCode}`) : null;
