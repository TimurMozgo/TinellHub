import { SHARES, sharePercent, TOTAL_WEIGHT } from '@/data/config';
import type { ShareId } from '@/types';

export interface SplitLine {
  id: ShareId;
  title: string;
  note: string;
  weight: number;
  /** Процент от цены */
  percent: number;
  amount: number;
  /** false — получателя нет, условие не выполнено или доля пока не выплачивается: она у платформы */
  received: boolean;
}

export type SplitContext = Partial<Record<ShareId, boolean>>;

/** Все условия выполнены — для витрин и примеров */
export const FULL: SplitContext = { manager: true, leader: true, consultant: true, promoter: true, friend: true, cashback: true };

/**
 * Делит комиссию одной продажи по весам сетки. poolPercent — общая комиссия оффера.
 * Каждая доля платится один раз, сумма строк всегда равна пулу: считаем в копейках, остаток округления забирает платформа.
 */
export const splitSale = (check: number, poolPercent: number, ctx: SplitContext): { pool: number; lines: SplitLine[]; platformTotal: number } => {
  const pool = Math.round(check * poolPercent);
  // вниз, чтобы доли вместе никогда не превысили пул
  const part = (weight: number) => Math.floor((pool * weight) / TOTAL_WEIGHT);
  const others = SHARES.filter((s) => s.id !== 'platform').reduce((a, s) => a + part(s.weight), 0);
  const lines = SHARES.map(
    (s): SplitLine => ({
      id: s.id,
      title: s.title,
      note: s.note,
      weight: s.weight,
      percent: sharePercent(s.id, poolPercent),
      amount: (s.id === 'platform' ? pool - others : part(s.weight)) / 100,
      received: s.id === 'platform' || s.id === 'seller' || (s.paid && !!ctx[s.id]),
    }),
  );
  const platformTotal = lines.filter((l) => l.id === 'platform' || !l.received).reduce((a, l) => a + Math.round(l.amount * 100), 0) / 100;
  return { pool: pool / 100, lines, platformTotal };
};

export const shareAmount = (check: number, poolPercent: number, id: ShareId): number => splitSale(check, poolPercent, {}).lines.find((l) => l.id === id)?.amount ?? 0;
