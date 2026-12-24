import { SHIPPED_OFFERS } from './setup';
import { buildTeamDb } from './fixtures';
import assert from 'node:assert/strict';
import test from 'node:test';
import { configError, editedOffer } from '@/data/config';
import { baseOffer } from '@/data/offers';
import { careerStatus, monthOf, replayCareer, uplineOf, type Person, type Sale } from '@/services/career';
import { FULL, splitSale } from '@/services/commission';
import { matchCategory, diffFromBase, editFromForm, makeOfferRow, validateOffer } from '@/services/offerForm';
import { allSales, balanceOf, buildView, promotersOf, replayOf, splitForBooking } from '@/services/ledger';
import { api } from '@/services/api';
import { dropOldDemoDb, readDb } from '@/services/db';
import { appLinkError, inviteLinkFor, tagLink } from '@/services/links';
import { issueTag, tagOf } from '@/services/tags';
import { bookingAlerts } from '@/services/survey';
import type { Booking } from '@/types';
import { isWeakDevice } from '@/lib/device';
import { validateCard, validateIban } from '@/lib/validation';

let n = 0;
const sale = (sellerId: string, month: string, check = 10000, day = 10): Sale => ({
  id: `s${n++}`, sellerId, offerId: 'quad', offerTitle: 'x', check, poolPercent: 15, createdAt: new Date(`${month}-${String(day).padStart(2, '0')}T12:00:00`).toISOString(),
});
const times = (id: string, month: string, k: number) => Array.from({ length: k }, () => sale(id, month));
const at = (ymd: string) => new Date(`${ymd}T12:00:00`);

test('сетка в data.js сходится', () => assert.equal(configError(), null));

test('чистый старт: в data.js нет офферов, в базе нет людей и заявок', () => {
  assert.equal(SHIPPED_OFFERS, 0);
  const { users, bookings, payouts, offers, tags } = readDb();
  assert.deepEqual([users, bookings, payouts, offers, tags], [{}, [], [], [], {}]);
});

test('первый оффер: админ добавил, он записан в базу, промоутер сохранил и получил свою метку', async () => {
  const form = { title: 'Прыжок', category: '', description: 'Прыжок с парашютом', priceUah: '4500', commissionPercent: '12,5', link: 't.me/some_bot/app', imageUrl: '' };
  await assert.rejects(api.admin.saveOffer(form));
  await api.auth.loginBrowser('admin');
  const saved = await api.admin.saveOffer(form);
  const stored = JSON.parse(localStorage.getItem('tinel-hub-db-v4')!).offers;
  assert.equal(stored.length, 1);
  assert.deepEqual([stored[0].id, stored[0].title, stored[0].priceUah, stored[0].commissionPercent, stored[0].link], [saved.id, 'Прыжок', 4500, 12.5, 'https://t.me/some_bot/app']);

  await api.auth.loginBrowser('promoter');
  await assert.rejects(api.admin.saveOffer(form));
  assert.equal((await api.offers.list())[0].id, saved.id);
  const { savedOffers, balance, team } = await api.folder.save(saved.id);
  assert.equal(savedOffers[0].link, `https://t.me/some_bot/app?startapp=${savedOffers[0].tag!.code}`);
  assert.deepEqual([balance.earned, team.length], [0, 0]);

  await api.auth.loginBrowser('admin');
  await api.admin.setOfferActive(saved.id, false);
  assert.equal((await api.offers.list())[0].isActive, false);
  // повторный вход не создаёт второй аккаунт
  assert.equal(Object.keys(readDb().users).length, 2);
  assert.equal((await api.admin.promoters()).length, 1);
  await api.admin.deleteOffer(saved.id);
  assert.ok(!(await api.offers.list()).some((o) => o.id === saved.id));
  await api.auth.loginBrowser('promoter');
  assert.equal((await api.me.load()).data.savedOffers.length, 0);
  await assert.rejects(api.admin.deleteOffer(saved.id));
  await api.auth.loginBrowser('admin');
});

test('имя и фото: приходят из Telegram, обновляются при открытии, вручную не меняются', async () => {
  const user = { id: 777, first_name: 'Иван', last_name: 'Орлов', username: 'ivan', photo_url: 'https://t.me/i/userpic/1.jpg' };
  const first = await api.auth.loginPromoter({ initData: 'x', user });
  assert.deepEqual([first.name, first.telegramUsername, first.photoUrl], ['Иван Орлов', 'ivan', user.photo_url]);
  // сменил имя и убрал фото в Telegram: подтянулось при следующем открытии, аккаунт тот же
  const next = (await api.auth.me({ id: 777, first_name: 'Пётр' }))!;
  assert.deepEqual([next.id, next.name, next.photoUrl], [first.id, 'Пётр', undefined]);
  assert.equal((await api.auth.loginPromoter({ initData: 'x', user })).name, 'Иван Орлов');
  // другой аккаунт Telegram на том же устройстве чужой кабинет не увидит
  assert.equal(await api.auth.me({ id: 778, first_name: 'Чужой' }), null);
  assert.ok(!('updateProfile' in api.me));
  // вне Telegram
  assert.equal((await api.auth.loginBrowser('promoter')).name, 'Гость');
  assert.equal((await api.auth.me())!.name, 'Гость');
});

test('старая демо-база удаляется, база со своими офферами остаётся', () => {
  const key = 'tinel-hub-db-v3';
  localStorage.setItem(key, JSON.stringify({ version: 3, offers: [{ id: 'mine' }] }));
  dropOldDemoDb();
  assert.ok(localStorage.getItem(key));
  localStorage.setItem(key, JSON.stringify({ version: 3, offers: [] }));
  dropOldDemoDb();
  assert.equal(localStorage.getItem(key), null);
});

test('сумма долей всегда равна комиссии оффера, в любой комбинации получателей', () => {
  for (const check of [1, 33, 999, 1250, 10000, 123457])
    for (const pool of [1, 7, 12.5, 15, 17, 30, 100])
      for (let mask = 0; mask < 16; mask++) {
        const s = splitSale(check, pool, { leader: !!(mask & 1), manager: !!(mask & 2), friend: !!(mask & 4), cashback: !!(mask & 8), consultant: true, promoter: true });
        const kop = (l: { amount: number }[]) => l.reduce((a, x) => a + Math.round(x.amount * 100), 0);
        assert.equal(kop(s.lines), Math.round(check * pool));
        assert.ok(s.lines.every((l) => l.amount >= 0));
        assert.equal(kop(s.lines.filter((l) => l.received && l.id !== 'platform')) + Math.round(s.platformTotal * 100), Math.round(check * pool));
      }
});

test('доли из ТЗ: 15% и 30% на 10 000 грн', () => {
  const at = (pool: number) => Object.fromEntries(splitSale(10000, pool, FULL).lines.map((l) => [l.id, [l.percent, l.amount]]));
  assert.deepEqual(at(15), { platform: [1, 100], manager: [1, 100], leader: [1, 100], consultant: [1, 100], promoter: [1, 100], seller: [5, 500], friend: [2, 200], cashback: [3, 300] });
  assert.deepEqual(at(30), { platform: [2, 200], manager: [2, 200], leader: [2, 200], consultant: [2, 200], promoter: [2, 200], seller: [10, 1000], friend: [4, 400], cashback: [6, 600] });
});

test('форма оффера: проверка полей и плоская строка', () => {
  const ok = { title: 'Прыжок', category: '', description: 'Прыжок с парашютом', priceUah: '4500', commissionPercent: '12,5', link: '', imageUrl: '' };
  assert.ok(Object.values(validateOffer(ok)).every((e) => !e));
  assert.ok(validateOffer({ ...ok, link: 'javascript:alert(1)' }).link);
  assert.ok(validateOffer({ ...ok, imageUrl: 'data:text/html,1' }).imageUrl);
  for (const c of ['', '0', '101', 'x']) assert.ok(validateOffer({ ...ok, commissionPercent: c }).commissionPercent, c);
  for (const c of ['', '0', '50']) assert.ok(validateOffer({ ...ok, priceUah: c }).priceUah, c);
  const row = makeOfferRow(ok, []);
  assert.equal(row.category, 'Другое');
  assert.equal(makeOfferRow({ ...ok, category: ' Туризм ' }, []).category, 'Туризм');
  assert.equal(matchCategory(' красота ', ['Красота']), 'Красота');
  assert.ok(validateOffer({ ...ok, category: 'х'.repeat(31) }).category);
  assert.equal(row.commissionPercent, 12.5);
  assert.ok(Object.values(row).every((v) => typeof v !== 'object'));
});

const team: Person[] = [{ id: 'L' }, ...['a', 'b', 'c'].map((id) => ({ id, mentorId: 'L' }))];

test('Консультант: ровно 3 продажи за один месяц, а не за два', () => {
  assert.equal(careerStatus(replayCareer([{ id: 'L' }], [...times('L', '2026-01', 2), ...times('L', '2026-02', 2)], at('2026-02-20')), 'L').role, 'promoter');
  assert.equal(careerStatus(replayCareer([{ id: 'L' }], times('L', '2026-02', 3), at('2026-02-20')), 'L').role, 'consultant');
});

test('Лидер: у каждого из трёх по 3 продажи, общая сумма команды не считается', () => {
  const own = times('L', '2026-01', 3);
  const r1 = replayCareer(team, [...own, ...times('a', '2026-02', 7), ...times('b', '2026-02', 2)], at('2026-02-20'));
  assert.equal(careerStatus(r1, 'L').role, 'consultant');
  const r2 = replayCareer(team, [...own, ...['a', 'b', 'c'].flatMap((x) => times(x, '2026-02', 3))], at('2026-02-20'));
  assert.equal(careerStatus(r2, 'L').role, 'leader');
});

test('Лидер: план месяца, предупреждение, понижение и возврат', () => {
  const people: Person[] = [...team, { id: 'new', mentorId: 'a' }];
  const crew = (m: string, k = 3) => ['a', 'b', 'c'].flatMap((x) => times(x, m, k));
  const base = [...times('L', '2026-01', 3), ...crew('2026-01')]; // Лидер с января, план действует с февраля
  const st = (d: string, extra: Sale[] = []) => careerStatus(replayCareer(people, [...base, ...extra], at(d)), 'L');
  assert.equal(st('2026-01-20').plan!.justPromoted, true);
  assert.deepEqual([st('2026-02-28').role, st('2026-02-28').plan!.missed], ['leader', 0]);
  assert.deepEqual([st('2026-03-31').role, st('2026-03-31').plan!.missed], ['leader', 1]);
  assert.equal(st('2026-04-01').role, 'consultant');
  assert.equal(st('2027-04-01').role, 'consultant'); // Консультант ниже не падает
  // март закрыт по плану целиком: счётчик обнуляется
  const march = [...times('L', '2026-03', 3), ...crew('2026-03'), sale('new', '2026-03')];
  assert.deepEqual([st('2026-04-01', march).role, st('2026-04-01', march).plan!.missed], ['leader', 0]);
  // без новичка план не выполнен, даже если продажи и команда есть
  assert.equal(st('2026-04-01', march.slice(0, -1)).role, 'consultant');
  // после понижения одной нормы команды мало: нужен весь план
  assert.equal(st('2026-05-20', crew('2026-05')).role, 'consultant');
  assert.equal(st('2026-05-20', crew('2026-05')).plan!.mode, 'return');
  assert.equal(st('2026-05-20', crew('2026-05')).next, null);
  assert.equal(st('2026-05-20', [...times('L', '2026-05', 3), ...crew('2026-05'), sale('new', '2026-05')]).role, 'leader');
});

test('Менеджер понижается до Лидера, а не сразу до Консультанта', () => {
  const people: Person[] = [{ id: 'M' }, ...['X', 'Y', 'Z'].flatMap((l) => [{ id: l, mentorId: 'M' }, ...[1, 2, 3].map((i) => ({ id: `${l}${i}`, mentorId: l }))])];
  const s = people.flatMap((p) => times(p.id, '2026-01', 3));
  const role = (d: string) => careerStatus(replayCareer(people, s, at(d)), 'M').role;
  assert.deepEqual([role('2026-01-20'), role('2026-03-31'), role('2026-04-01')], ['manager', 'manager', 'leader']);
});

test('доход идёт только вверх по своей цепочке и один раз', () => {
  // M пригласил L, X, Y; у каждого по три человека; у a есть свой приглашённый d
  const people: Person[] = [
    { id: 'M' },
    ...['L', 'X', 'Y'].map((id) => ({ id, mentorId: 'M' })),
    ...['L', 'X', 'Y'].flatMap((l) => [1, 2, 3].map((i) => ({ id: `${l}${i}`, mentorId: l }))),
    { id: 'd', mentorId: 'L1' },
  ];
  const sales = people.flatMap((p) => times(p.id, '2026-02', 3));
  const r = replayCareer(people, sales, at('2026-02-20'));
  assert.equal(r.roleIn('M', '2026-02'), 'manager');
  assert.deepEqual(uplineOf(r, 'L1', '2026-02'), { leader: 'L', manager: 'M' });
  assert.deepEqual(uplineOf(r, 'd', '2026-02'), { leader: 'L', manager: 'M' }); // Консультант между ними не мешает
  assert.deepEqual(uplineOf(r, 'L', '2026-02'), { leader: undefined, manager: 'M' });
  assert.deepEqual(uplineOf(r, 'M', '2026-02'), { leader: undefined, manager: undefined });
});

test('приглашения по кругу не вешают расчёт', () => {
  const r = replayCareer([{ id: 'a', mentorId: 'b' }, { id: 'b', mentorId: 'a' }], times('a', '2026-02', 3), at('2026-02-20'));
  assert.deepEqual(r.chain('a'), ['b']);
});

for (const day of ['2026-12-22T11:00:00', '2027-01-01T00:20:00', '2027-01-01T09:00:00', '2027-03-31T23:00:00']) {
  test(`команда на ${day}`, () => {
    const now = new Date(day);
    const db = buildTeamDb(now);
    const r = replayOf(db, now);
    const role = (id: string) => r.roleIn(id, r.current);
    assert.equal(role('oleg'), 'manager');
    assert.equal(role('timur'), 'leader');
    assert.equal(role('vanya'), 'consultant');
    assert.equal(role('sveta'), 'promoter');
    assert.equal(r.salesIn('sveta', r.current), 2);
    const sales = allSales(db);
    const views = promotersOf(db).map((u) => buildView(db, u.id, now));
    // весь доход людей вместе не превышает 5% + 1% + 1% оборота
    const income = views.reduce((a, v) => a + v.data.balance.earned, 0);
    assert.ok(income <= sales.reduce((a, s) => a + s.check, 0) * 0.07 + 0.01);
    for (const v of views) assert.ok(v.data.balance.available >= 0, v.user.name);
    for (const s of sales) assert.ok(new Date(s.createdAt) <= now);
    const timur = views.find((v) => v.user.id === 'timur')!.data;
    // со Светы (2 продажи) доход ждёт, с Вани идёт
    assert.equal(timur.team.find((t) => t.id === 'sveta')!.monthIncome, 0);
    assert.ok(timur.team.find((t) => t.id === 'vanya')!.monthIncome > 0);
    assert.ok(timur.balance.waiting > 0);
    // третья продажа Светы включает доход со всех трёх
    const sv = sales.filter((s) => s.sellerId === 'sveta' && monthOf(s.createdAt) === r.current);
    db.data.sveta.transactions.push({ ...db.data.sveta.transactions[0], id: 'third', check: 1000, amount: 50, createdAt: now.toISOString() });
    const after = buildView(db, 'timur', now).data.team.find((t) => t.id === 'sveta')!;
    assert.equal(after.role, 'consultant');
    assert.equal(Math.round(after.monthIncome * 100), sv.reduce((a, s) => a + s.check, 0) + 1000);
    for (const b of db.bookings) {
      const x = splitForBooking(db, replayOf(db, now), b);
      if (x) assert.equal(x.lines.reduce((a, l) => a + Math.round(l.amount * 100), 0), b.finalAmount! * 15);
    }
  });
}

test('баланс: отклонённая выплата возвращается, активная и выплаченная вычитаются', () => {
  const tx = [{ id: 't', kind: 'sale' as const, offerId: 'quad', offerTitle: '', amount: 2000, check: 40000, status: 'available' as const, createdAt: '' }];
  const p = (status: 'paid' | 'rejected' | 'requested', amount: number) => ({ id: status, number: '', userId: '', userName: '', amount, method: 'card' as const, requisites: '', status, createdAt: '', updatedAt: '' });
  assert.equal(balanceOf(tx, [p('paid', 500), p('rejected', 700), p('requested', 600)]).available, 900);
});

test('правка оффера из data.js хранит только изменённые поля', () => {
  const base = baseOffer('quad')!;
  const form = { title: base.title, category: '', description: base.description, priceUah: String(base.price), commissionPercent: '20', link: '', imageUrl: '' };
  const edit = editFromForm(form, base);
  assert.deepEqual(edit, { commissionPercent: 20 });
  assert.equal(editedOffer(base, edit).commissionPercent, 20);
  assert.equal(editedOffer(base, edit).visitPhrase, base.visitPhrase);
  assert.equal(editFromForm({ ...form, commissionPercent: '15' }, base), undefined);
  assert.deepEqual(editFromForm(form, base, { isActive: false }), { commissionPercent: 20, isActive: false });
  assert.equal(diffFromBase({ isActive: true }, base), undefined);
  assert.equal(editedOffer(base, { title: 'Багги' }).visitPhrase, '«Багги»');
});

test('точка в меню: новая заявка и опрос без ответа', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const b = (id: string, status: 'waiting' | 'in_work' | 'done', visitAt: string, finished?: boolean) =>
    ({ id, status, visitAt, survey: finished === undefined ? undefined : { answers: {}, finished } }) as unknown as Booking;
  const future = '2026-12-25T12:00:00Z';
  const past = '2026-12-20T12:00:00Z';
  assert.deepEqual(bookingAlerts([b('1', 'waiting', future), b('2', 'in_work', future), b('3', 'done', past), b('4', 'done', past, true), b('5', 'in_work', past, false)], now), ['new:1', 'survey:3', 'survey:5']);
});

test('проверка карты и IBAN', () => {
  assert.equal(validateCard('4242 4242 4242 4242'), null);
  assert.ok(validateCard('4242 4242 4242 4243'));
  assert.equal(validateIban('UA21 3223 1300 0002 6007 2335 6600 1'), null);
  assert.ok(validateIban('UA22 3223 1300 0002 6007 2335 6600 1'));
});

test('метка: своя у каждой пары, годится для startapp и не меняется при повторной выдаче', () => {
  const db = buildTeamDb(at('2026-12-22'));
  const codes = Object.values(db.tags).map((t) => t.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => /^[A-Za-z0-9_-]{1,64}$/.test(c)));
  for (const u of promotersOf(db)) for (const s of db.data[u.id].savedOffers) assert.ok(tagOf(db, u.id, s.offerId), `${u.id} ${s.offerId}`);
  const tag = tagOf(db, 'denis', 'quad')!;
  assert.equal(issueTag(db, 'denis', baseOffer('quad')!), tag);
});

test('ссылка с меткой: мини-апп, сайт и оффер без адреса', () => {
  const quad = baseOffer('quad')!;
  const link = (l: string) => tagLink({ ...quad, link: l }, 'quad_x1');
  assert.equal(link(''), null);
  assert.equal(link('https://t.me/some_bot/app'), 'https://t.me/some_bot/app?startapp=quad_x1');
  assert.equal(link('t.me/some_bot/app'), 'https://t.me/some_bot/app?startapp=quad_x1');
  // start= открыл бы чат с ботом
  assert.equal(link('https://t.me/some_bot?start=old&startapp=old'), 'https://t.me/some_bot?startapp=quad_x1');
  assert.equal(new URL(link('https://site.example/p?a=1')!).searchParams.get('utm_content'), 'quad_x1');
  assert.equal(link('https://site.example/p?a=1')!.includes('a=1&'), true);
  for (const bad of ['javascript:alert(1)', 'https://t.me/', 'https://t.me/+invite', 't.me/ab', 'some_bot']) assert.ok(appLinkError(bad), bad);
  for (const ok of ['', 't.me/some_bot/app', 'https://t.me/some_bot', 'https://site.example']) assert.equal(appLinkError(ok), null, ok);
  assert.equal(inviteLinkFor('TIMUR777', ''), null);
  assert.equal(inviteLinkFor('TIMUR777', 't.me/some_bot/app'), 'https://t.me/some_bot/app?startapp=ref_TIMUR777');
});

test('заморозка метки: деньги уходят из доступных, остальные метки не страдают, снятие возвращает', () => {
  const now = at('2026-12-22');
  const db = buildTeamDb(now);
  const view = () => buildView(db, 'timur', now).data;
  const before = view();
  const tag = tagOf(db, 'timur', 'fitness')!;
  Object.assign(tag, { status: 'blocked', frozen: true });
  const after = view();
  const total = (b: typeof before.balance) => Math.round((b.pending + b.available + b.frozen + b.inPayout + b.paid) * 100);
  assert.ok(after.balance.frozen > 0 && after.balance.available < before.balance.available && after.balance.available >= 0);
  assert.equal(total(after.balance), total(before.balance));
  assert.equal(after.balance.earned, before.balance.earned);
  assert.ok(after.transactions.every((t) => (t.status === 'frozen') === (t.kind === 'sale' && t.offerId === 'fitness')));
  assert.equal(after.savedOffers.find((s) => s.offerId === 'barber')!.tag!.status, 'active');
  // доход наставника с этих продаж не замораживается
  assert.equal(buildView(db, 'oleg', now).data.balance.frozen, 0);
  Object.assign(tag, { status: 'active', frozen: false });
  assert.deepEqual(view().balance, before.balance);
});

test('заморозку нельзя обойти выводом: выплаченное вычитается из незамороженного', () => {
  const tx = (status: 'available' | 'frozen', amount: number) => ({ id: status, kind: 'sale' as const, offerId: 'quad', offerTitle: '', amount, check: 0, status, createdAt: '' });
  const paid = { id: 'p', number: '', userId: '', userName: '', amount: 800, method: 'card' as const, requisites: '', status: 'paid' as const, createdAt: '', updatedAt: '' };
  const b = balanceOf([tx('available', 500), tx('frozen', 1000)], [paid]);
  assert.deepEqual([b.available, b.frozen], [0, 700]);
});

test('слабое устройство: класс из Telegram важнее памяти и ядер', () => {
  const tg = (c: string) => `Mozilla/5.0 (Linux; Android 13) Telegram-Android/11.3.3 (Samsung SM-A045F; Android 13; SDK 33; ${c})`;
  assert.equal(isWeakDevice({ userAgent: tg('LOW'), deviceMemory: 8 }), true);
  assert.equal(isWeakDevice({ userAgent: tg('HIGH'), deviceMemory: 2 }), false);
  assert.equal(isWeakDevice({ userAgent: 'Mozilla/5.0', deviceMemory: 2 }), true);
  assert.equal(isWeakDevice({ userAgent: 'iPhone' }), false);
});
