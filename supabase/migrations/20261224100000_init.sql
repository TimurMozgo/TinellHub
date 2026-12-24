-- TinellHub: таблицы хаба.
-- Напрямую из браузера к ним доступа нет ни у кого: RLS включён, политик нет, права ролей anon и authenticated отозваны.
-- Все чтения и записи идут через функцию hub, она проверяет подпись Telegram и роль.

create sequence public.booking_number_seq start 1001;
create sequence public.payout_number_seq start 1001;

-- Промоутеры. Одна строка на Telegram-аккаунт
create table public.promoters (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,
  name text not null,
  telegram_username text,
  photo_url text,
  referral_code text not null unique,
  -- кто пригласил: ставится один раз при регистрации
  mentor_id uuid references public.promoters (id) check (mentor_id <> id),
  settings jsonb not null default '{"notifications": true, "haptics": true}',
  seen_alerts text[] not null default '{}',
  tour_done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.promoters (mentor_id);

create table public.offers (
  id text primary key,
  title text not null,
  category text not null default 'Другое',
  description text not null default '',
  terms text not null default '',
  visit_phrase text,
  price_uah numeric(12, 2) not null check (price_uah > 0),
  -- общая комиссия партнёра, % от цены
  commission_percent numeric(5, 2) not null check (commission_percent > 0 and commission_percent <= 100),
  image_url text not null default '' check (length(image_url) <= 600000),
  -- адрес мини-аппа партнёра: https://t.me/бот/app
  link text not null default '',
  -- начало кода метки
  code text not null unique,
  geo text not null default '',
  hold_days integer not null default 3 check (hold_days >= 0),
  payout_type text not null default 'sale' check (payout_type in ('sale', 'lead')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ключ, которым сервер мини-аппа партнёра подписывает события. Храним только SHA-256
create table public.offer_keys (
  offer_id text primary key references public.offers (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now()
);

-- Личные метки: один код на пару «промоутер + оффер», он стоит в startapp
create table public.tags (
  code text primary key check (code ~ '^[A-Za-z0-9_]{1,64}$'),
  promoter_id uuid not null references public.promoters (id),
  offer_id text not null references public.offers (id),
  status text not null default 'active' check (status in ('active', 'paused', 'blocked')),
  frozen boolean not null default false,
  warnings integer not null default 0,
  reason text,
  -- когда оффер добавлен в «Сохранённые»; null — убран, но код остаётся за промоутером
  saved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (promoter_id, offer_id)
);
create index on public.tags (offer_id);

-- Заявки клиентов. Завершённая заявка и есть продажа: по ней считаются комиссии, ранги и доход команды
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'TH-' || nextval('public.booking_number_seq'),
  offer_id text not null references public.offers (id),
  offer_title text not null,
  promoter_id uuid not null references public.promoters (id),
  tag_code text not null references public.tags (code),
  -- номер заявки в мини-аппе партнёра: защита от повторов
  external_id text not null,
  client_name text not null,
  client_phone text not null default '',
  comment text,
  visit_at timestamptz not null,
  total numeric(12, 2) not null check (total > 0),
  prepayment numeric(12, 2) not null default 0 check (prepayment >= 0),
  final_amount numeric(12, 2),
  status text not null default 'waiting' check (status in ('waiting', 'in_work', 'done')),
  -- комиссия оффера на момент заявки: правка оффера не меняет прошлые продажи
  pool_percent numeric(5, 2) not null,
  -- комиссия промоутера, фиксируется при завершении
  commission numeric(12, 2),
  survey jsonb,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  unique (offer_id, external_id),
  check (status <> 'done' or (final_amount > 0 and commission >= 0 and completed_at is not null))
);
create index on public.bookings (promoter_id, created_at desc);
create index on public.bookings (tag_code);
create index on public.bookings (completed_at) where status = 'done';

-- Журнал событий от мини-аппов: открыл, заявка, предоплата, оплата, опрос
create table public.events (
  id bigint generated always as identity primary key,
  type text not null check (type in ('open', 'booking', 'prepaid', 'completed', 'survey')),
  offer_id text not null references public.offers (id),
  tag_code text not null references public.tags (code),
  booking_id uuid references public.bookings (id),
  -- обезличенный id посетителя от партнёра
  visitor text,
  created_at timestamptz not null default now()
);
create index on public.events (tag_code, created_at);
-- один посетитель за сутки считается одним переходом
create unique index events_one_open_per_day on public.events (tag_code, visitor, ((created_at at time zone 'Europe/Kyiv')::date))
  where type = 'open' and visitor is not null;

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'PO-' || nextval('public.payout_number_seq'),
  promoter_id uuid not null references public.promoters (id),
  amount numeric(12, 2) not null check (amount > 0),
  method text not null check (method in ('card', 'iban')),
  requisites text not null,
  status text not null default 'requested' check (status in ('requested', 'processing', 'paid', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payouts (promoter_id);
-- у промоутера не больше одной открытой заявки на вывод
create unique index payouts_one_open on public.payouts (promoter_id) where status in ('requested', 'processing');

alter table public.promoters enable row level security;
alter table public.offers enable row level security;
alter table public.offer_keys enable row level security;
alter table public.tags enable row level security;
alter table public.bookings enable row level security;
alter table public.events enable row level security;
alter table public.payouts enable row level security;

revoke all on public.promoters, public.offers, public.offer_keys, public.tags, public.bookings, public.events, public.payouts from anon, authenticated;
revoke all on sequence public.booking_number_seq, public.payout_number_seq from anon, authenticated;
