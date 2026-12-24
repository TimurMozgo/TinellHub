import { PAYOUT_RULES } from '@/data/config';
import { normalizeCard, normalizeIban, validateCard, validateIban } from '@/lib/validation';
import type { AppData, PayoutMethod } from '@/types';
import { ApiError } from './db';

export interface PayoutRequest {
  amount: number;
  method: PayoutMethod;
  requisites: string;
}

/** Можно ли вывести эту сумму: одна открытая заявка, минимум, остаток и реквизиты */
export const checkPayout = (p: PayoutRequest, { balance, payouts }: Pick<AppData, 'balance' | 'payouts'>): Pick<PayoutRequest, 'amount' | 'requisites'> => {
  const amount = Math.round(p.amount * 100) / 100;
  if (payouts.some((x) => x.status === 'requested' || x.status === 'processing')) throw new ApiError('Дождитесь решения по текущей заявке');
  if (!(amount >= PAYOUT_RULES.minAmount)) throw new ApiError(`Минимальная сумма вывода ${PAYOUT_RULES.minAmount} грн`);
  if (amount > balance.available) throw new ApiError('На балансе нет такой суммы');
  const bad = p.method === 'card' ? validateCard(p.requisites) : validateIban(p.requisites);
  if (bad) throw new ApiError(bad);
  return { amount, requisites: p.method === 'card' ? normalizeCard(p.requisites) : normalizeIban(p.requisites) };
};
