import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { OfferRow } from '@/data/config';

// Месяц закрывается по киевскому времени, тестовые даты строим в нём же
process.env.TZ = 'Europe/Kyiv';

// data.js и хранилище рассчитаны на браузер: даём им window и память вместо localStorage
const w = {} as Window & typeof globalThis;
const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true });
define('window', w);
define('localStorage', storage());
define('sessionStorage', storage());
Object.assign(w, { addEventListener: () => undefined });
new Function('window', readFileSync(path.resolve('public/data.js'), 'utf8'))(w);

// правила проверяем на базе в памяти, без обращений к настоящему серверу
w.TINEL_DATA!.server = { url: '' };

/** Сколько офферов лежит в самом data.js, до подстановки тестовых */
export const SHIPPED_OFFERS = w.TINEL_DATA!.offers!.length;

const row = (id: string, title: string, priceUah: number, visitPhrase: string): OfferRow => ({
  id, title, priceUah, visitPhrase, category: 'Другое', description: title, commissionPercent: 15, link: '', code: id.slice(0, 4).toUpperCase(), holdDays: 3, isActive: true,
});

w.TINEL_DATA!.offers = [
  row('quad', 'Квадроциклы', 2950, 'на квадроциклах'),
  row('barber', 'Барбершоп', 1000, 'в барбершопе'),
  row('fitness', 'Фитнес-клуб', 8100, 'в фитнес-клубе'),
];
