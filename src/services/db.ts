import type { OfferEdit, OfferRow } from '@/data/config';
import type { Booking, Payout, Session, Tag, User, UserData } from '@/types';

/**
 * База данных поверх localStorage для работы без сервера: таблицы users, data, bookings, payouts.
 * Структура повторяет то, что вернул бы REST API.
 */
export interface DbSchema {
  version: 4;
  users: Record<string, User>;
  data: Record<string, UserData>;
  /** Заявки клиентов: их видят промоутер и админ */
  bookings: Booking[];
  payouts: Payout[];
  /** Офферы, добавленные админом через форму */
  offers: OfferRow[];
  /** Правки офферов из data.js: только изменённые поля, ключ — id оффера */
  offerEdits: Record<string, OfferEdit>;
  /** Личные метки, ключ — «промоутер:оффер» */
  tags: Record<string, Tag>;
}

// v4: чистый старт без демо-данных, базы прошлых версий не подхватываем
const KEY = 'tinel-hub-db-v4';
const SESSION_KEY = 'tinel-hub-session-v4';
const OLD_KEY = 'tinel-hub-db-v3';

const empty = (): DbSchema => ({ version: 4, users: {}, data: {}, bookings: [], payouts: [], offers: [], offerEdits: {}, tags: {} });

let cache: DbSchema | null = null;
let storageBroken = false;
/** База пришла с сервера: localStorage не читаем и не пишем */
let managed = false;

/** Подставить базу, загруженную с сервера: дальше все расчёты идут по ней */
export const setServerDb = (db: Partial<DbSchema>): DbSchema => {
  managed = true;
  cache = { ...empty(), ...db };
  return cache;
};
export const isServerDb = (): boolean => managed;

export const readDb = (): DbSchema => {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as DbSchema) : null;
    cache = parsed && parsed.version === 4 ? parsed : empty();
  } catch {
    cache = empty();
  }
  return cache;
};

/** Демо-база прошлой версии только занимает место. Если админ добавлял в неё свои офферы, не трогаем */
export const dropOldDemoDb = (): void => {
  try {
    const raw = localStorage.getItem(OLD_KEY);
    if (raw && !(JSON.parse(raw) as Partial<DbSchema>).offers?.length) localStorage.removeItem(OLD_KEY);
  } catch {
    /* не критично */
  }
};

/** Если база изменилась в другой вкладке (например, админ открыт отдельно), перечитываем её */
export const invalidateDb = (): void => {
  if (!storageBroken && !managed) cache = null;
};

export const writeDb = (mutator: (db: DbSchema) => void): DbSchema => {
  // перед записью берём свежую версию, чтобы не затереть изменения из другой вкладки
  invalidateDb();
  const db = readDb();
  mutator(db);
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // хранилище переполнено или недоступно — данные остаются в памяти до перезагрузки
    storageBroken = true;
  }
  return db;
};

/** Запись, которая обязана попасть на диск: если место в браузере кончилось, откатываем и сообщаем */
export const writeDbStrict = (mutator: (db: DbSchema) => void): void => {
  invalidateDb();
  const before = JSON.stringify(readDb());
  const wasBroken = storageBroken;
  writeDb(mutator);
  if (storageBroken) {
    cache = JSON.parse(before) as DbSchema;
    storageBroken = wasBroken;
    throw new ApiError('В браузере закончилось место. Вставьте картинку ссылкой или возьмите файл поменьше');
  }
};

/**
 * Сессия своя у каждой вкладки: можно открыть промоутера и админа рядом.
 * Новая вкладка начинает с последнего входа.
 */
export const readSession = (): Session | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    sessionStorage.setItem(SESSION_KEY, raw);
    return raw === 'none' ? null : (JSON.parse(raw) as Session);
  } catch {
    return null;
  }
};

export const writeSession = (s: Session | null): void => {
  const raw = s ? JSON.stringify(s) : 'none';
  try {
    sessionStorage.setItem(SESSION_KEY, raw);
    localStorage.setItem(SESSION_KEY, raw);
  } catch {
    /* не критично */
  }
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) invalidateDb();
  });
}

/** Имитация сетевой задержки, чтобы были видны скелетоны и состояния загрузки */
export const delay = (ms = 450): Promise<void> => new Promise((r) => setTimeout(r, ms + Math.random() * 250));

export class ApiError extends Error {}
