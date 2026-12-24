-- Листы на русском для просмотра в Table Editor. Данные берутся из рабочих таблиц public, копий нет.
-- Схема «Хаб» не подключена к API, а anon и authenticated не имеют к ней доступа.
create schema "Хаб";
revoke all on schema "Хаб" from public, anon, authenticated;

create view "Хаб"."Промоутеры" with (security_invoker = true) as
select
  p.name as "Имя",
  p.telegram_username as "Ник в Telegram",
  p.telegram_id as "Telegram ID",
  m.name as "Кто пригласил",
  coalesce(b.sales, 0) as "Продаж",
  coalesce(b.earned, 0) as "Комиссия за свои продажи, грн",
  coalesce(b.held, 0) as "Из неё на удержании, грн",
  coalesce(o.waiting, 0) as "В заявках на вывод, грн",
  coalesce(o.paid, 0) as "Выплачено, грн",
  p.referral_code as "Код приглашения",
  date_trunc('minute', p.created_at at time zone 'Europe/Kyiv') as "Дата регистрации"
from public.promoters p
left join public.promoters m on m.id = p.mentor_id
left join (
  select b.promoter_id, count(*) as sales, sum(b.commission) as earned,
    sum(b.commission) filter (where b.completed_at + make_interval(days => f.hold_days) > now()) as held
  from public.bookings b join public.offers f on f.id = b.offer_id
  where b.status = 'done' group by b.promoter_id
) b on b.promoter_id = p.id
left join (
  select promoter_id, sum(amount) filter (where status in ('requested', 'processing')) as waiting, sum(amount) filter (where status = 'paid') as paid
  from public.payouts group by promoter_id
) o on o.promoter_id = p.id
order by p.created_at desc;

create view "Хаб"."Офферы" with (security_invoker = true) as
select
  f.title as "Название",
  f.category as "Категория",
  f.price_uah as "Цена, грн",
  f.commission_percent as "Общая комиссия, %",
  f.link as "Мини-апп партнёра",
  case when f.is_active then 'в каталоге' else 'снят' end as "Статус",
  f.hold_days as "Удержание, дней",
  case when k.offer_id is null then 'нет' else 'да' end as "Ключ партнёра выдан",
  case when f.image_url = '' then 'нет' else 'да' end as "Картинка",
  f.description as "Описание",
  f.terms as "Условия",
  date_trunc('minute', f.created_at at time zone 'Europe/Kyiv') as "Добавлен",
  date_trunc('minute', f.updated_at at time zone 'Europe/Kyiv') as "Изменён"
from public.offers f left join public.offer_keys k on k.offer_id = f.id
order by f.created_at desc;

create view "Хаб"."Метки" with (security_invoker = true) as
select
  t.code as "Код метки",
  p.name as "Промоутер",
  f.title as "Оффер",
  case t.status when 'active' then 'активна' when 'paused' then 'пауза' else 'заблокирована' end as "Статус",
  case when t.frozen then 'да' else 'нет' end as "Комиссии заморожены",
  t.warnings as "Предупреждений",
  t.reason as "Причина",
  (select count(*) from public.events e where e.tag_code = t.code and e.type = 'open') as "Переходов",
  (select count(*) from public.bookings b where b.tag_code = t.code) as "Заявок",
  (select count(*) from public.bookings b where b.tag_code = t.code and b.status = 'done') as "Продаж",
  date_trunc('minute', t.created_at at time zone 'Europe/Kyiv') as "Выдана"
from public.tags t join public.promoters p on p.id = t.promoter_id join public.offers f on f.id = t.offer_id
order by t.created_at desc;

create view "Хаб"."Заявки и продажи" with (security_invoker = true) as
select
  b.number as "Номер",
  case b.status when 'waiting' then 'ожидание' when 'in_work' then 'в работе' else 'завершено' end as "Статус",
  b.offer_title as "Оффер",
  p.name as "Промоутер",
  b.client_name as "Клиент",
  b.client_phone as "Телефон",
  b.total as "Сумма заявки, грн",
  b.prepayment as "Предоплата, грн",
  b.final_amount as "Оплачено всего, грн",
  b.commission as "Комиссия промоутера, грн",
  b.pool_percent as "Общая комиссия, %",
  b.comment as "Комментарий",
  b.tag_code as "Код метки",
  b.external_id as "Номер у партнёра",
  date_trunc('minute', b.visit_at at time zone 'Europe/Kyiv') as "Время визита",
  date_trunc('minute', b.created_at at time zone 'Europe/Kyiv') as "Создана",
  date_trunc('minute', b.completed_at at time zone 'Europe/Kyiv') as "Завершена"
from public.bookings b join public.promoters p on p.id = b.promoter_id
order by b.created_at desc;

create view "Хаб"."Выплаты" with (security_invoker = true) as
select
  o.number as "Номер",
  p.name as "Промоутер",
  o.amount as "Сумма, грн",
  case o.status when 'requested' then 'запрошена' when 'processing' then 'в обработке' when 'paid' then 'выплачена' else 'отклонена' end as "Статус",
  case o.method when 'card' then 'карта' else 'IBAN' end as "Куда",
  o.requisites as "Реквизиты",
  o.reason as "Причина отказа",
  date_trunc('minute', o.created_at at time zone 'Europe/Kyiv') as "Запрошена",
  date_trunc('minute', o.updated_at at time zone 'Europe/Kyiv') as "Изменена"
from public.payouts o join public.promoters p on p.id = o.promoter_id
order by o.created_at desc;

create view "Хаб"."События" with (security_invoker = true) as
select
  date_trunc('second', e.created_at at time zone 'Europe/Kyiv') as "Когда",
  case e.type when 'open' then 'открыл мини-апп' when 'booking' then 'заявка' when 'prepaid' then 'предоплата' when 'completed' then 'оплата' else 'опрос' end as "Событие",
  f.title as "Оффер",
  p.name as "Промоутер",
  b.number as "Заявка",
  e.tag_code as "Код метки"
from public.events e
join public.tags t on t.code = e.tag_code
join public.promoters p on p.id = t.promoter_id
join public.offers f on f.id = e.offer_id
left join public.bookings b on b.id = e.booking_id
order by e.created_at desc;

create view "Хаб"."Администраторы" with (security_invoker = true) as
select a.telegram_id as "Telegram ID", p.name as "Имя", date_trunc('minute', a.created_at at time zone 'Europe/Kyiv') as "Добавлен"
from public.admins a left join public.promoters p on p.telegram_id = a.telegram_id
order by a.created_at;
