import type { TelegramUser } from '@/lib/telegram';
import type { AccountKind } from '@/types';
import { sessionError } from './errors';

const enc = new TextEncoder();
const INIT_DATA_TTL = 24 * 3600;
const SESSION_TTL = 24 * 3600;

const hmacKey = (secret: BufferSource, usage: 'sign' | 'verify') => crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
const hmac = async (secret: BufferSource, data: string) => crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(data));

const fromHex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
const toHex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

export const sha256 = async (s: string): Promise<string> => toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

/**
 * Проверка initData по правилам Telegram: core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Подпись сравнивает crypto.subtle.verify, время ответа не зависит от того, где расхождение.
 */
export const verifyInitData = async (initData: unknown, botToken: string, now = Date.now()): Promise<TelegramUser> => {
  const bad = sessionError('Telegram не подтвердил вход. Закройте хаб и откройте его заново');
  if (typeof initData !== 'string' || !initData || initData.length > 8192) throw bad;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash') ?? '';
  if (!/^[0-9a-f]{64}$/.test(hash)) throw bad;
  params.delete('hash');
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = await hmac(enc.encode('WebAppData'), botToken);
  if (!(await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), fromHex(hash), enc.encode(check)))) throw bad;
  const age = now / 1000 - Number(params.get('auth_date'));
  if (!(age > -300 && age < INIT_DATA_TTL)) throw sessionError('Вход устарел. Закройте хаб и откройте его заново');
  const user = JSON.parse(params.get('user') ?? 'null') as (TelegramUser & { is_bot?: boolean }) | null;
  if (!user || !Number.isSafeInteger(user.id) || user.is_bot) throw bad;
  return user;
};

export interface SessionToken {
  kind: AccountKind;
  telegramId: number;
}

/** Ключ сессий выводится из токена бота: если токен перевыпустить, все сессии закончатся */
const sessionSecret = (botToken: string) => hmac(enc.encode('TinellHubSession'), botToken);

export const signSession = async (s: SessionToken, botToken: string, now = Date.now()): Promise<string> => {
  const body = `${s.kind}.${s.telegramId}.${Math.floor(now / 1000) + SESSION_TTL}`;
  return `${body}.${toHex(await hmac(await sessionSecret(botToken), body))}`;
};

export const readSessionToken = async (token: string, botToken: string, now = Date.now()): Promise<SessionToken> => {
  const m = /^((promoter|admin)\.(\d{1,16})\.(\d{1,12}))\.([0-9a-f]{64})$/.exec(token);
  const ok = m && (await crypto.subtle.verify('HMAC', await hmacKey(await sessionSecret(botToken), 'verify'), fromHex(m[5]), enc.encode(m[1])));
  if (!ok || Number(m[4]) * 1000 < now) throw sessionError('Сессия истекла. Закройте хаб и откройте его заново');
  return { kind: m[2] as AccountKind, telegramId: Number(m[3]) };
};
