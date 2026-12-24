import { shareAmount } from '@/services/commission';
import { ApiError } from '@/services/db';
import type { TransactionSql } from 'postgres';
import { HttpError } from './errors';

/** Деньги с копейками. Верхняя граница спасает от опечаток и переполнения колонки */
export const money = (v: unknown, name: string, min = 0.01): number => {
  const n = typeof v === 'number' ? Math.round(v * 100) / 100 : NaN;
  if (!(n >= min && n <= 100_000_000)) throw new ApiError(`${name}: укажите сумму числом`);
  return n;
};

/** Клиент доплатил: продажа засчитана, комиссия промоутера зафиксирована по проценту из заявки */
export const completeBooking = async (tx: TransactionSql, id: string, finalAmount: number) => {
  const [b] = await tx`select * from public.bookings where id = ${id} for update`;
  if (!b) throw new HttpError(404, 'Заявка не найдена');
  if (b.status === 'done') throw new HttpError(409, 'Заявка уже завершена');
  if (finalAmount < Number(b.prepayment)) throw new ApiError('Итоговая сумма не может быть меньше предоплаты');
  const [done] = await tx`
    update public.bookings set status = 'done', final_amount = ${finalAmount}, commission = ${shareAmount(finalAmount, Number(b.pool_percent), 'seller')},
      confirmed_at = coalesce(confirmed_at, now()), completed_at = now()
    where id = ${id} returning *`;
  return done;
};
