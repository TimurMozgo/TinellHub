import type { Sql } from 'postgres';
import { ApiError } from '@/services/db';
import { methods, type Env } from './api';
import { HttpError } from './errors';
import { handlePartner } from './partner';

// Куки не используются, вход только по токену из заголовка, поэтому адрес сайта можно не ограничивать
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-hub-session', 'Access-Control-Max-Age': '86400' };
const MAX_BODY = 1_000_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** POST /hub — хаб, { method, args }. POST /hub/partner — события партнёров, без CORS: их шлёт сервер, а не страница */
export const createHandler =
  (sql: Sql, env: Env) =>
  async (req: Request): Promise<Response> => {
    const partner = /\/partner\/?$/.test(new URL(req.url).pathname);
    const headers = partner ? {} : CORS;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return json({ error: 'Нужен POST' }, 405, headers);
    try {
      const text = await req.text();
      if (text.length > MAX_BODY) throw new HttpError(413, 'Слишком большой запрос');
      let body: Record<string, unknown> | null = null;
      try {
        body = JSON.parse(text);
      } catch {
        /* ниже */
      }
      if (!body || typeof body !== 'object') throw new ApiError('Нужен JSON');
      if (partner) return json(await handlePartner(sql, req.headers.get('x-partner-key'), body));
      const name = String(body.method);
      const method = Object.hasOwn(methods, name) ? methods[name] : undefined;
      if (!method) throw new HttpError(404, 'Неизвестный метод');
      const result = await method({ sql, env, token: req.headers.get('x-hub-session') ?? '' }, ...(Array.isArray(body.args) ? body.args : []));
      return json({ result }, 200, headers);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message }, e instanceof HttpError ? e.status : 400, headers);
      // подробности только в логах функции
      console.error(e);
      return json({ error: 'Ошибка сервера. Попробуйте ещё раз' }, 500, headers);
    }
  };
