export const DAY_MS = 86_400_000;

export const toYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const daysAgo = (n: number, from = new Date()): Date => {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
};

export const startOfMonth = (d = new Date()): Date => new Date(d.getFullYear(), d.getMonth(), 1);
