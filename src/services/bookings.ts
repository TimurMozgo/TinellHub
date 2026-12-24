import { DEFAULT_POOL } from '@/data/config';
import { getOffer } from '@/data/offers';
import { toYmd } from '@/lib/date';
import { uid } from '@/lib/random';
import type { Booking, Transaction, UserData } from '@/types';
import { commissionFor } from './calc';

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
