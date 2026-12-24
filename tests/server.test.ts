import './setup';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import postgres from 'postgres';
import { createHandler } from '../server/handler';

/**
 * Функция hub на настоящем Postgres. Нужна пустая база: DATABASE_URL=postgres://… npm run test:server
 * Схема public в этой базе пересоздаётся.
 */
const url = process.env.DATABASE_URL;
if (!url || !/@?(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('Укажите в DATABASE_URL локальную тестовую базу: её схема public будет очищена');

const BOT = '123456:TEST-token';
const ADMIN = 1;
const sql = postgres(url, { prepare: false, max: 5, onnotice: () => undefined });
const handler = createHandler(sql, { botToken: BOT, adminIds: [ADMIN] });

const initData = (id: number, name = `User ${id}`, o: { token?: string; age?: number } = {}): string => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - (o.age ?? 0)), query_id: 'AAA', signature: 'sig', user: JSON.stringify({ id, first_name: name, photo_url: 'https://t.me/i/x.svg' }) });
  const secret = createHmac('sha256', 'WebAppData').update(o.token ?? BOT).digest();
  p.set('hash', createHmac('sha256', secret).update([...p].map(([k, v]) => `${k}=${v}`).sort().join('\n')).digest('hex'));
  return p.toString();
};

const post = async (path: string, headers: Record<string, string>, body: unknown) => {
  const res = await handler(new Request(`http://x/hub${path}`, { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const call = async (token: string, method: string, ...args: unknown[]): Promise<any> => {
  const r = await post('', { 'x-hub-session': token }, { method, args });
  if (r.status !== 200) throw Object.assign(new Error(r.body.error), { status: r.status });
  return r.body.result;
};
const partner = (key: string, body: unknown) => post('/partner', { 'x-partner-key': key }, body);
const login = async (id: number, ref: string | null = null): Promise<{ token: string; user: any }> => call('', 'auth.loginPromoter', initData(id), ref);
const fails = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: any) => (assert.equal(e.status, status, e.message), true));

let admin = '';
let offer: any;
let key = '';
const form = { title: 'Массаж', description: 'Расслабляющий массаж спины', priceUah: '1000', commissionPercent: '15', link: 't.me/massage_bot/app', imageUrl: '' };
let n = 0;
const sell = async (code: string, total = 1000) => {
  const externalId = `s${++n}`;
  assert.equal((await partner(key, { type: 'booking', code, externalId, clientName: 'Клиент', total })).status, 200);
  const r = await partner(key, { type: 'completed', externalId, finalAmount: total });
  assert.equal(r.body.status, 'done', JSON.stringify(r.body));
  return externalId;
};
const tagFor = async (token: string): Promise<string> => (await call(token, 'folder.save', offer.id)).savedOffers[0].tag.code;

before(async () => {
  await sql.unsafe('drop schema if exists "Хаб" cascade; drop schema public cascade; create schema public');
  await sql.unsafe(`do $$ begin
    if not exists (select from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  end $$; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;`);
  for (const f of readdirSync('supabase/migrations').sort()) await sql.unsafe(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  admin = (await call('', 'auth.loginAdmin', initData(ADMIN))).token;
  offer = await call(admin, 'admin.saveOffer', form);
  key = await call(admin, 'admin.issueOfferKey', offer.id);
});
after(() => sql.end());

test('из браузера таблицы закрыты: anon и authenticated не читают и не пишут', async () => {
  const tables = await sql`select tablename, rowsecurity from pg_tables where schemaname = 'public'`;
  assert.equal(tables.length, 8);
  for (const { tablename, rowsecurity } of tables) {
    assert.equal(rowsecurity, true, tablename);
    for (const role of ['anon', 'authenticated'])
      for (const q of [`select * from public.${tablename}`, `delete from public.${tablename}`])
        await assert.rejects(sql.begin(async (tx) => { await tx.unsafe(`set local role ${role}`); await tx.unsafe(q); }), /permission denied/);
  }
});

test('подпись Telegram: чужой токен, подмена и старые данные не проходят', async () => {
  await fails(call('', 'auth.loginPromoter', initData(50, 'X', { token: 'other' })), 401);
  await fails(call('', 'auth.loginPromoter', initData(50).replace('User+50', 'User+51')), 401);
  await fails(call('', 'auth.loginPromoter', initData(50, 'X', { age: 25 * 3600 })), 401);
  await fails(call('', 'auth.loginPromoter', ''), 401);
  await fails(call('', 'auth.loginAdmin', initData(50)), 403);
  assert.equal((await sql`select 1 from promoters where telegram_id = 50`).length, 0);
});

test('роли: промоутер не попадает в админку, поддельная сессия не работает', async () => {
  const { token, user } = await login(60);
  assert.equal(user.name, 'User 60');
  for (const m of ['admin.summary', 'admin.promoters', 'admin.bookings', 'admin.payouts', 'admin.tags']) await fails(call(token, m), 403);
  await fails(call(token, 'admin.saveOffer', form), 403);
  await fails(call(token, 'admin.markPaid', '00000000-0000-0000-0000-000000000000'), 403);
  await fails(call(token.replace('promoter', 'admin'), 'admin.summary'), 401);
  await fails(call(token.replace('60', '1'), 'me.load'), 401);
  await fails(call('', 'me.load'), 401);
  await fails(call(admin, 'me.load'), 403);
  await fails(call(token, 'constructor'), 404);
  // убрали из списка админов — старая сессия больше не действует
  const other = createHandler(sql, { botToken: BOT, adminIds: [] });
  const r = await other(new Request('http://x/hub', { method: 'POST', headers: { 'x-hub-session': admin }, body: JSON.stringify({ method: 'admin.summary' }) }));
  assert.equal(r.status, 403);
});

test('админ из таблицы: доступ есть, пока он в списке', async () => {
  assert.equal(await call('', 'auth.isAdmin', initData(2)), false);
  await fails(call('', 'auth.isAdmin', initData(2, 'X', { token: 'other' })), 401);
  await fails(call('', 'auth.loginAdmin', initData(2)), 403);
  await sql`insert into admins (telegram_id) values (2)`;
  assert.equal(await call('', 'auth.isAdmin', initData(2)), true);
  const { token } = await call('', 'auth.loginAdmin', initData(2));
  await call(token, 'admin.summary');
  await sql`delete from admins where telegram_id = 2`;
  await fails(call(token, 'admin.summary'), 403);
  assert.equal(await call(token, 'auth.me', initData(2)), null);
});

test('профиль обновляется из Telegram, чужой аккаунт кабинет не видит', async () => {
  const { token } = await login(61);
  assert.equal((await call(token, 'auth.me', initData(61, 'Новое имя'))).name, 'Новое имя');
  assert.equal(await call(token, 'auth.me', initData(62)), null);
});

test('оффер, метка и продажа: клик, заявка, предоплата, оплата, повторы', async () => {
  const { token } = await login(70);
  const saved = (await call(token, 'folder.save', offer.id)).savedOffers[0];
  assert.match(saved.tag.code, /^[a-z0-9]+_[a-z0-9]{8}$/);
  assert.equal(saved.link, `https://t.me/massage_bot/app?startapp=${saved.tag.code}`);
  const code = saved.tag.code;

  assert.equal((await partner('bad', { type: 'open', code })).status, 401);
  assert.equal((await partner(key, { type: 'open', code: 'nope' })).status, 404);
  assert.equal((await partner(key, { type: 'open', code, visitor: 'v1' })).body.counted, true);
  assert.equal((await partner(key, { type: 'open', code, visitor: 'v1' })).body.counted, false);

  const booking = { type: 'booking', code, externalId: 'a1', clientName: 'Оля', clientPhone: '+380501112233', visitAt: '2026-12-31T15:00:00+02:00', total: 1000, prepayment: 300 };
  const [x, y] = await Promise.all([partner(key, booking), partner(key, booking)]);
  assert.deepEqual([x.status, y.status], [200, 200]);
  assert.equal((await call(token, 'bookings.mine')).length, 1);
  assert.equal((await partner(key, { type: 'prepaid', externalId: 'a1' })).body.status, 'in_work');
  assert.equal((await partner(key, { type: 'completed', externalId: 'a1', finalAmount: 200 })).status, 400);

  // своя категория сохраняется, а старая версия сайта без этого поля её не сбрасывает
  assert.equal((await call(admin, 'admin.saveOffer', { ...form, category: 'Массаж и СПА' }, offer.id)).category, 'Массаж и СПА');
  await call(admin, 'admin.saveOffer', form, offer.id);
  assert.equal((await call(token, 'offers.list')).find((o: any) => o.id === offer.id).category, 'Массаж и СПА');

  // правка оффера не меняет комиссию по уже принятой заявке
  await call(admin, 'admin.saveOffer', { ...form, commissionPercent: '30' }, offer.id);
  const paid = { type: 'completed', externalId: 'a1', finalAmount: 1200 };
  const done = await Promise.all([partner(key, paid), partner(key, paid)]);
  assert.deepEqual(done.map((r) => !!r.body.duplicate).sort(), [false, true]);
  await call(admin, 'admin.saveOffer', form, offer.id);

  const { data } = await call(token, 'me.load');
  assert.equal(data.transactions.length, 1);
  assert.equal(data.balance.earned, 60);
  assert.equal(data.balance.pending, 60);
  assert.deepEqual([data.savedOffers[0].clicks, data.savedOffers[0].conversions, data.savedOffers[0].earned], [1, 1, 60]);
  assert.equal((await partner(key, { type: 'survey', externalId: 'a1', answers: { visited: true, hack: true }, finished: true })).status, 200);
  assert.deepEqual((await call(token, 'bookings.mine'))[0].survey.answers, { visited: true });

  // убрал и вернул оффер: метка прежняя
  await call(token, 'folder.remove', offer.id);
  assert.equal(await tagFor(token), code);
});

test('ключ партнёра работает только со своим оффером, новый ключ отключает старый', async () => {
  const { token } = await login(71);
  const code = await tagFor(token);
  const second = await call(admin, 'admin.saveOffer', { ...form, title: 'Другой' });
  const k1 = await call(admin, 'admin.issueOfferKey', second.id);
  assert.equal((await partner(k1, { type: 'booking', code, externalId: 'z', clientName: 'К', total: 500 })).status, 404);
  assert.equal((await partner(k1, { type: 'completed', externalId: 'a1', finalAmount: 500 })).status, 404);
  await call(admin, 'admin.issueOfferKey', second.id);
  assert.equal((await partner(k1, { type: 'open', code })).status, 401);
  await call(admin, 'admin.setOfferActive', second.id, false);
  await assert.rejects(call(token, 'folder.save', second.id), /приостановлен/);
});

test('блокировка метки: новых заявок нет, начатую можно завершить', async () => {
  const { token } = await login(72);
  const code = await tagFor(token);
  await partner(key, { type: 'booking', code, externalId: 'b1', clientName: 'К', total: 500 });
  await assert.rejects(call(admin, 'admin.updateTag', code, { status: 'blocked', frozen: true, reason: '' }));
  await call(admin, 'admin.updateTag', code, { status: 'blocked', frozen: true, reason: 'Спам в чатах' });
  assert.equal((await partner(key, { type: 'booking', code, externalId: 'b2', clientName: 'К', total: 500 })).status, 409);
  assert.equal((await partner(key, { type: 'completed', externalId: 'b1', finalAmount: 500 })).body.status, 'done');
  const { data } = await call(token, 'me.load');
  assert.equal(data.balance.frozen, 25);
  assert.equal(data.savedOffers[0].tag.reason, 'Спам в чатах');
});

test('вывод: два запроса сразу не выведут одни деньги дважды', async () => {
  const { token } = await login(80);
  const code = await tagFor(token);
  await sell(code, 20000);
  const req = { amount: 600, method: 'card', requisites: '4111 1111 1111 1111' };
  await assert.rejects(call(token, 'me.requestPayout', req), /нет такой суммы/);
  await sql`update bookings set completed_at = now() - interval '4 days' where tag_code = ${code}`;
  await assert.rejects(call(token, 'me.requestPayout', { ...req, amount: 100 }), /Минимальная/);
  await assert.rejects(call(token, 'me.requestPayout', { ...req, amount: -5 }));
  const res = await Promise.allSettled([1, 2, 3].map(() => call(token, 'me.requestPayout', req)));
  assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1);
  const [p] = await call(admin, 'admin.payouts');
  await assert.rejects(call(admin, 'admin.markPaid', p.id));
  await call(admin, 'admin.takePayout', p.id);
  await call(admin, 'admin.markPaid', p.id);
  await assert.rejects(call(admin, 'admin.rejectPayout', p.id, 'поздно'));
  const { data } = await call(token, 'me.load');
  assert.deepEqual([data.balance.paid, data.balance.available], [600, 400]);
});

test('команда: пригласить может Консультант, лишнего о других промоутеру не видно', async () => {
  const boss = await login(90);
  // Промоутер ещё никого не закрепляет
  assert.equal(await call('', 'auth.inviter', initData(99), boss.user.referralCode), null);
  const code = await tagFor(boss.token);
  for (let i = 0; i < 3; i++) await sell(code);
  assert.equal(await call('', 'auth.inviter', initData(99), boss.user.referralCode), 'User 90');
  const kids = [];
  for (const id of [91, 92, 93]) kids.push(await login(id, boss.user.referralCode));
  for (const k of kids) {
    const c = await tagFor(k.token);
    for (let i = 0; i < 3; i++) await sell(c);
  }
  const { user, data } = await call(boss.token, 'me.load');
  assert.equal(user.role, 'leader');
  assert.equal(data.team.length, 3);
  // 9 продаж команды по 1000 грн, доля Лидера 1%
  assert.equal(data.transactions.filter((t: any) => t.kind === 'network').reduce((a: number, t: any) => a + t.amount, 0), 90);
  assert.equal((await call(boss.token, 'bookings.mine')).length, 3);
  assert.ok(!JSON.stringify(data).includes('telegramId'));
  // повторный вход по чужой ссылке пригласившего не меняет
  await login(91, 'THOTHER');
  assert.equal((await sql`select mentor_id from promoters where telegram_id = 91`)[0].mentor_id, boss.user.id);
});

test('экраны админа: сводка сходится, заявку можно провести вручную', async () => {
  const { token } = await login(95);
  await partner(key, { type: 'booking', code: await tagFor(token), externalId: 'm1', clientName: 'К', total: 700, prepayment: 100 });
  const { booking } = (await call(admin, 'admin.bookings')).find((x: any) => x.booking.total === 700);
  await assert.rejects(call(admin, 'bookings.complete', booking.id, 700), /предоплату/);
  await call(admin, 'bookings.confirmPrepayment', booking.id);
  assert.equal((await call(admin, 'bookings.complete', booking.id, 700)).commission, 35);
  await call(admin, 'admin.markReviewed', booking.id);
  const s = await call(admin, 'admin.summary');
  assert.equal(Math.round((s.sellers + s.network + s.clients + s.platform) * 100), Math.round(s.pool * 100));
  assert.ok((await call(admin, 'admin.tags')).length >= 5);
  const people = await call(admin, 'admin.promoters');
  assert.equal((await call(admin, 'admin.promoter', people[0].user.id)).user.id, people[0].user.id);
});

test('настройки, обучение и просмотренные заявки сохраняются', async () => {
  const { token } = await login(96);
  const d = await call(token, 'me.updateSettings', { haptics: false, role: 'manager' });
  assert.deepEqual(d.settings, { haptics: false, notifications: true });
  assert.equal((await call(token, 'me.markTourDone')).tourDone, true);
  assert.deepEqual((await call(token, 'me.markAlertsSeen')).alerts, []);
  await partner(key, { type: 'booking', code: await tagFor(token), externalId: 'q1', clientName: 'К', total: 700 });
  assert.equal((await call(token, 'me.load')).data.alerts.length, 1);
  assert.deepEqual((await call(token, 'me.markAlertsSeen')).alerts, []);
});

test('русские листы: сходятся с хабом и закрыты от браузера', async () => {
  const views = await sql`select viewname from pg_views where schemaname = 'Хаб'`;
  assert.equal(views.length, 7);
  for (const { viewname } of views) {
    await sql.unsafe(`select * from "Хаб"."${viewname}"`);
    for (const role of ['anon', 'authenticated'])
      await assert.rejects(sql.begin(async (tx) => { await tx.unsafe(`set local role ${role}`); await tx.unsafe(`select * from "Хаб"."${viewname}"`); }), /permission denied/);
  }
  const { token } = await login(80);
  const { balance } = (await call(token, 'me.load')).data;
  const [row] = await sql`select * from "Хаб"."Промоутеры" where "Telegram ID" = 80`;
  assert.deepEqual([Number(row['Комиссия за свои продажи, грн']), Number(row['Из неё на удержании, грн']), Number(row['Выплачено, грн'])], [balance.earned, balance.pending, balance.paid]);
});

test('удаление оффера: без заявок — вместе с метками, с заявками — отказ', async () => {
  const { token } = await login(97);
  const extra = await call(admin, 'admin.saveOffer', { ...form, title: 'Лишний' });
  const k = await call(admin, 'admin.issueOfferKey', extra.id);
  const code = (await call(token, 'folder.save', extra.id)).savedOffers.find((s: any) => s.offerId === extra.id).tag.code;
  await partner(k, { type: 'open', code });
  await fails(call(token, 'admin.deleteOffer', extra.id), 403);
  await call(admin, 'admin.deleteOffer', extra.id);
  assert.ok(!(await call(token, 'offers.list')).some((o: any) => o.id === extra.id));
  assert.equal((await call(token, 'me.load')).data.savedOffers.length, 0);
  assert.equal((await partner(k, { type: 'open', code })).status, 401);
  const before = await call(admin, 'admin.summary');
  await fails(call(admin, 'admin.deleteOffer', offer.id), 409);
  assert.deepEqual(await call(admin, 'admin.summary'), before);
});
