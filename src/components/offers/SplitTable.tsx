import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { FULL, splitSale } from '@/services/commission';

const pct = (n: number) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%`;

/** Доли 8 участников в гривнах от цены и комиссии оффера — та же функция, что считает реальные продажи. Только для админа */
export const SplitTable = ({ price, poolPercent }: { price: number; poolPercent: number }) => {
  const { lines, pool } = splitSale(price, poolPercent, FULL);
  const cols = 'grid grid-cols-[minmax(0,1fr)_52px_88px] gap-2 px-4';
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-bg/60">
      {lines.map((l) => (
        <div key={l.id} className={cn(cols, 'items-center border-b border-white/5 py-2')}>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">{l.title}</p>
            {!l.received && <p className="text-[11px] leading-snug text-muted">остаётся платформе</p>}
          </div>
          <span className="text-right font-num text-[13px] font-bold text-white/70">{pct(l.percent)}</span>
          <span className="text-right font-num text-[13px] font-bold">{formatMoney(l.amount)}</span>
        </div>
      ))}
      <div className={cn(cols, 'py-2.5 text-[13px] font-extrabold')}>
        <span>Вся комиссия</span>
        <span className="text-right font-num">{pct(poolPercent)}</span>
        <span className="text-right font-num">{formatMoney(pool)}</span>
      </div>
    </div>
  );
};
