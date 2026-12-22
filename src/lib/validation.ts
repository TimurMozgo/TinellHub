export const validateName = (v: string): string | null => {
  const t = v.trim();
  if (!t) return 'Укажите имя';
  if (t.length < 2) return 'Имя слишком короткое';
  if (t.length > 40) return 'Не более 40 символов';
  return null;
};

const digits = (v: string): string => v.replace(/\D/g, '');

/** Контрольная цифра карты (алгоритм Луна) — ловит опечатки до отправки денег */
const luhn = (d: string): boolean =>
  [...d].reverse().reduce((s, c, i) => {
    const n = Number(c) * (i % 2 ? 2 : 1);
    return s + (n > 9 ? n - 9 : n);
  }, 0) % 10 === 0;

export const normalizeCard = digits;
export const normalizeIban = (v: string): string => v.replace(/\s/g, '').toUpperCase();

export const validateCard = (v: string): string | null => {
  const d = digits(v);
  if (!d) return 'Укажите номер карты';
  if (d.length !== 16) return 'В номере карты должно быть 16 цифр';
  return luhn(d) ? null : 'Проверьте номер карты, в нём опечатка';
};

export const validateIban = (v: string): string | null => {
  const s = normalizeIban(v);
  if (!s) return 'Укажите IBAN';
  if (!/^UA\d{27}$/.test(s)) return 'IBAN должен начинаться с UA и содержать 27 цифр';
  // стандартная проверка IBAN: остаток от деления на 97 равен 1
  const num = [...(s.slice(4) + s.slice(0, 4))].map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
  const mod = [...num].reduce((r, c) => (r * 10 + Number(c)) % 97, 0);
  return mod === 1 ? null : 'Проверьте IBAN, в нём опечатка';
};
