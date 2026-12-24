import { useState } from 'react';
import { api } from '@/services/api';
import { toast } from '@/store/toastStore';
import type { Booking } from '@/types';
import { formatMoney } from './format';
import { haptic } from './telegram';

/** Два шага заявки: предоплата получена → клиент приехал. Обычно их присылает мини-апп партнёра, но админ может отметить и вручную */
export const useBookingActions = (refresh: () => Promise<void>) => {
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (b: Booking, kind: 'prepay' | 'complete', amount?: number) => {
    setBusy(b.id);
    try {
      if (kind === 'prepay') {
        await api.bookings.confirmPrepayment(b.id);
        toast.success(`${b.number}: предоплата получена`, 'Статус «В работе» у промоутера');
      } else {
        const done = await api.bookings.complete(b.id, amount ?? b.total);
        toast.success(`${b.number}: заявка завершена`, `Промоутеру начислено ${formatMoney(done.commission ?? 0)}`);
      }
      haptic('success');
      await refresh();
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return { busy, act };
};
