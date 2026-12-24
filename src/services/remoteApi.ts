import { HUB_FUNCTION } from '@/data/config';
import { getOffer } from '@/data/offers';
import { getWebApp } from '@/lib/telegram';
import type { AccountKind, Offer, User } from '@/types';
import type { Api, TelegramLogin } from './api';
import { ApiError, readSession, setServerDb, writeSession } from './db';

/** Клиент функции hub в Supabase. Права, деньги и ранги проверяет и считает сервер, здесь только запросы */

class SessionError extends ApiError {}

const request = async <T>(method: string, args: unknown[]): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(HUB_FUNCTION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hub-Session': readSession()?.token ?? '' },
      body: JSON.stringify({ method, args }),
    });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте интернет');
  }
  const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
  if (res.status === 401) throw new SessionError(body?.error ?? 'Сессия истекла');
  if (!res.ok || !body) throw new ApiError(body?.error ?? 'Сервер не ответил. Попробуйте ещё раз');
  return body.result as T;
};

const signIn = async (method: string, args: unknown[]): Promise<User> => {
  const { token, user } = await request<{ token: string; user: User }>(method, args);
  writeSession({ token, userId: user.id, createdAt: new Date().toISOString() });
  return user;
};

let kind: AccountKind = 'promoter';
const signInAs = (k: AccountKind, tg: TelegramLogin): Promise<User> => {
  kind = k;
  return k === 'admin' ? signIn('auth.loginAdmin', [tg.initData]) : signIn('auth.loginPromoter', [tg.initData, tg.inviteRef ?? null]);
};

/** Запрос с сессией. Если она истекла, один раз входим заново по данным Telegram */
const call = async <T>(method: string, ...args: unknown[]): Promise<T> => {
  try {
    return await request<T>(method, args);
  } catch (e) {
    const wa = getWebApp();
    const user = wa?.initDataUnsafe.user;
    if (!(e instanceof SessionError) || !wa || !user) throw e;
    await signInAs(kind, { initData: wa.initData, user });
    return request<T>(method, args);
  }
};

/** Метод сервера с тем же именем и теми же аргументами, что у локальной версии */
const rpc =
  <A extends unknown[], R>(method: string) =>
  (...args: A): Promise<R> =>
    call<R>(method, ...args);

type Rpc<F> = F extends (...a: infer A) => Promise<infer R> ? (...a: A) => Promise<R> : never;
const section = <K extends 'me' | 'folder' | 'bookings' | 'admin'>(name: K): { [M in keyof Api[K]]: Rpc<Api[K][M]> } =>
  new Proxy({} as { [M in keyof Api[K]]: Rpc<Api[K][M]> }, { get: (_, method) => rpc(`${name}.${String(method)}`) });

export const remoteApi: Api = {
  auth: {
    loginPromoter: (tg) => signInAs('promoter', tg),
    loginAdmin: (tg) => signInAs('admin', tg),
    async loginBrowser() {
      throw new ApiError('Откройте хаб в Telegram: вход работает только там');
    },
    async isAdmin() {
      const initData = getWebApp()?.initData;
      return initData ? request<boolean>('auth.isAdmin', [initData]).catch(() => false) : false;
    },
    async inviter(ref) {
      const initData = getWebApp()?.initData;
      return initData ? request<string | null>('auth.inviter', [initData, ref]).catch(() => null) : null;
    },
    async me() {
      const initData = getWebApp()?.initData;
      if (!initData || !readSession()) return null;
      const user = await request<User | null>('auth.me', [initData]).catch(() => null);
      if (user) kind = user.kind;
      return user;
    },
    async logout() {
      writeSession(null);
    },
  },
  offers: {
    async list() {
      const offers = await call<Parameters<typeof setServerDb>[0]['offers']>('offers.list');
      return setServerDb({ offers }).offers.map((o) => getOffer(o.id) as Offer);
    },
  },
  me: section('me'),
  folder: section('folder'),
  bookings: section('bookings'),
  admin: section('admin'),
};
