export const DAY_MS = 86_400_000;

export const toYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Часовой пояс, по которому закрывается месяц. Не зависит от телефона и от сервера, он живёт по UTC */
export const HUB_TZ = 'Europe/Kyiv';

const hubFormat = new Intl.DateTimeFormat('en-CA', { timeZone: HUB_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Дата YYYY-MM-DD по времени хаба */
export const hubYmd = (d: Date): string => hubFormat.format(d);

export const daysAgo = (n: number, from = new Date()): Date => {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
};

export const startOfMonth = (d = new Date()): Date => new Date(d.getFullYear(), d.getMonth(), 1);
