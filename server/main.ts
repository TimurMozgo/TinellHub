import postgres from 'npm:postgres@3.4.11';
import { createHandler } from './handler';

/** Точка входа функции hub в Supabase. SUPABASE_DB_URL платформа подставляет сама, остальное задаётся в секретах */
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() ?? '';
const adminIds = (Deno.env.get('ADMIN_TELEGRAM_IDS') ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
const handler = createHandler(sql, { botToken, adminIds });

Deno.serve((req) => {
  // без токена подписи проверялись бы пустым ключом, который может подобрать любой
  if (botToken) return handler(req);
  console.error('Не задан секрет TELEGRAM_BOT_TOKEN');
  return Promise.resolve(new Response(JSON.stringify({ error: 'Сервер не настроен' }), { status: 503, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' } }));
});
