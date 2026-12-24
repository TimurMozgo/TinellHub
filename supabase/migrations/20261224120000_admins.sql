-- Администраторы хаба по Telegram ID. Список сверяется при каждом запросе: удалили строку — доступ пропал сразу
create table public.admins (
  telegram_id bigint primary key,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
