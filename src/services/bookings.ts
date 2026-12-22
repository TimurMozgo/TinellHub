import { DEFAULT_POOL } from '@/data/config';
import { getOffer } from '@/data/offers';
import { toYmd } from '@/lib/date';
import { uid } from '@/lib/random';
import type { Booking, BookingStatus, Transaction, UserData } from '@/types';
import { commissionFor } from './calc';

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  waiting: 'Ожидание',
  in_work: 'В работе',
  done: 'Завершено',
};

/** Короткий уникальный номер заявки: TH-4821 */
export const makeBookingNumber = (existing: Booking[], rnd: () => number = Math.random): string => {
  const taken = new Set(existing.map((b) => b.number));
  let number = '';
  do {
    number = `TH-${Math.floor(1000 + rnd() * 9000)}`;
  } while (taken.has(number));
  return number;
};

const digitsOf = (s: string): string => s.replace(/\D/g, '');

/** Поиск заявки по номеру (с TH- или без), имени клиента или цифрам телефона */
export const matchesBookingQuery = (b: Booking, query: string): boolean => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (b.number.toLowerCase().includes(q)) return true;
  if (b.clientName.toLowerCase().includes(q)) return true;
  const d = digitsOf(q);
  if (d.length >= 2 && digitsOf(b.number).includes(d)) return true;
  if (d.length >= 3 && digitsOf(b.clientPhone).includes(d)) return true;
  return false;
};

export const isToday = (iso: string, now = new Date()): boolean => toYmd(new Date(iso)) === toYmd(now);

export type PartnerTab = 'waiting' | 'in_work' | 'today' | 'done';

export const filterPartnerTab = (list: Booking[], tab: PartnerTab): Booking[] => {
  const byVisit = (a: Booking, b: Booking) => a.visitAt.localeCompare(b.visitAt);
  switch (tab) {
    case 'waiting':
      return list.filter((b) => b.status === 'waiting').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case 'in_work':
      return list.filter((b) => b.status === 'in_work').sort(byVisit);
    case 'today':
      return list
        .filter((b) => b.status !== 'done' && isToday(b.visitAt))
        .sort(byVisit);
    case 'done':
      return list
        .filter((b) => b.status === 'done')
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  }
};

/**
 * Шаг 2 партнёра: клиент приехал и доплатил. Заявка завершается, продажа попадает в журнал,
 * от него пересчитываются статистика, ранги и доход команды.
 */
export const completeBooking = (booking: Booking, data: UserData, finalAmount: number, now = new Date()): { booking: Booking; data: UserData } => {
  const offer = getOffer(booking.offerId);
  const poolPercent = booking.poolPercent ?? offer?.commissionPercent ?? DEFAULT_POOL;
  const amount = offer ? commissionFor(offer, finalAmount, poolPercent) : 0;
  const createdAt = now.toISOString();
  const tx: Transaction = {
    id: uid('tx_'),
    kind: 'sale',
    offerId: booking.offerId,
    offerTitle: booking.offerTitle,
    amount,
    check: finalAmount,
    poolPercent,
    status: 'pending',
    createdAt,
    bookingNumber: booking.number,
  };
  return {
    booking: { ...booking, poolPercent, status: 'done', finalAmount, commission: amount, completedAt: createdAt },
    data: {
      ...data,
      transactions: [tx, ...data.transactions],
      savedOffers: data.savedOffers.map((s) =>
        s.offerId === booking.offerId ? { ...s, conversions: s.conversions + 1, earned: Math.round((s.earned + amount) * 100) / 100 } : s,
      ),
    },
  };
};

/** Ожидаемая комиссия промоутера по заявке (до завершения считается от ориентировочной суммы) */
export const expectedCommission = (b: Booking): number => {
  if (b.commission !== undefined) return b.commission;
  const offer = getOffer(b.offerId);
  return offer ? commissionFor(offer, b.total, b.poolPercent) : 0;
};

/** Мок-скриншот перевода для демо-заявок */
export const receiptMock = (amount: number, name: string): string => {
  const esc = (s: string) => s.replace(/[&<>"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320" viewBox="0 0 240 320">
<rect width="240" height="320" rx="18" fill="#f4f6f8"/>
<circle cx="120" cy="62" r="26" fill="#21a038"/>
<path d="M108 62l8 8 16-16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<text x="120" y="122" font-family="Arial" font-size="15" fill="#555" text-anchor="middle">Перевод выполнен</text>
<text x="120" y="160" font-family="Arial" font-size="30" font-weight="bold" fill="#111" text-anchor="middle">${amount.toLocaleString('ru-RU')} грн</text>
<text x="120" y="200" font-family="Arial" font-size="12" fill="#777" text-anchor="middle">Отправитель</text>
<text x="120" y="220" font-family="Arial" font-size="14" fill="#222" text-anchor="middle">${esc(name)}</text>
<text x="120" y="262" font-family="Arial" font-size="12" fill="#777" text-anchor="middle">Назначение: предоплата</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

/** Уменьшить загруженный скриншот, чтобы он поместился в localStorage */
export const compressImage = (file: File, maxSide = 720): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Файл не похож на изображение'));
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * k);
        canvas.height = Math.round(img.height * k);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(reader.result as string);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
