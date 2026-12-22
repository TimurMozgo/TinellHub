import { TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  label: string;
  value: string;
  icon: ReactNode;
  accent?: 'cyan' | 'profit' | 'electric' | 'warn';
  delta?: number | null;
  sub?: string;
  className?: string;
}

const accents = {
  cyan: 'text-cyan bg-cyan/10',
  profit: 'text-profit bg-profit/10',
  electric: 'text-[#6BA6FF] bg-electric/15',
  warn: 'text-warn bg-warn/10',
};

export const KpiCard = ({ label, value, icon, accent = 'cyan', delta, sub, className }: Props) => (
  <div className={cn('rounded-3xl border border-line bg-card p-4', className)}>
    <div className="flex items-center justify-between">
      <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl', accents[accent])}>{icon}</span>
      {delta !== undefined && delta !== null && (
        <span className={cn('flex items-center gap-0.5 text-[11px] font-bold', delta >= 0 ? 'text-profit' : 'text-danger')}>
          {delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {delta >= 0 ? '+' : ''}
          {delta.toFixed(0)}%
        </span>
      )}
    </div>
    <p className="mt-3 text-xs font-semibold text-muted">{label}</p>
    <p className="mt-0.5 truncate font-num text-[22px] font-extrabold leading-tight tracking-tight">{value}</p>
    {sub && <p className="mt-0.5 truncate text-[11px] text-muted">{sub}</p>}
  </div>
);
