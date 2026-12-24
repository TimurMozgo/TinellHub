# Сервер хаба в Supabase

Одна база и одна функция `hub`. Исходники функции в `server/` и `src/services/`: ранги, комиссии и баланс сервер считает тем же кодом, что и сайт.

## Как устроена защита

- Таблицы из браузера закрыты полностью: RLS включён, политик нет, права `anon` и `authenticated` отозваны. Все запросы идут через функцию.
- Вход: функция проверяет подпись `initData` токеном бота. Данные старше 24 часов не принимаются.
- Сессия живёт 24 часа, подписана ключом, который выводится из токена бота.
- Админы — таблица `admins` (Telegram ID), список сверяется при каждом запросе. Вместо таблицы можно задать секрет `ADMIN_TELEGRAM_IDS`.
- Ключи партнёров хранятся только в виде SHA-256.
- Функция ходит в базу по `SUPABASE_DB_URL`, его Supabase подставляет сама. Ключи `service_role` и `anon` не используются нигде.

## Запуск вручную

1. Создайте проект на supabase.com, регион Frankfurt.
2. SQL Editor: выполните по порядку файлы из `supabase/migrations/`, каждый один раз. Затем добавьте админа: `insert into admins (telegram_id) values (ВАШ_ID);`
3. Edge Functions, Secrets: `TELEGRAM_BOT_TOKEN` — токен бота, в котором открывается хаб.
4. `npm install && npm run build:server`, затем Edge Functions, Deploy a new function, Via Editor: имя `hub`, вставьте содержимое `supabase/functions/hub/index.ts`. В настройках функции выключите проверку JWT.
   Или через CLI: `npx supabase functions deploy hub --project-ref <ref>`, проверку JWT он выключит сам по `config.toml`.
5. В `public/data.js` впишите `server: { url: 'https://<ref>.supabase.co' }`.

Не знаете свой Telegram ID: нажмите «Войти» на входе администратора внутри Telegram, хаб покажет его в сообщении.

## Когда обновлять функцию

После правок в `server/`, `src/services/` или в правилах `public/data.js` (комиссии, ранги, вывод, опрос). Иначе сервер продолжит считать по старым цифрам.

## Тесты

`DATABASE_URL=postgres://… npm run test:server` на локальном Postgres. **Схема `public` в этой базе очищается**, поэтому адрес не с localhost тест не примет.
