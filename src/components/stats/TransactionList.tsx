import { ArrowDownLeft, Receipt, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney } from '@/lib/format';
import { filterTransactions } from '@/services/stats';
import type { Transaction, TransactionStatus } from '@/types';
import { StatusBadge } from '../ui/Badges';

const filters: { value: TransactionStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'available', label: 'Доступно' },
  { value: 'pending', label: 'Удержание' },
  { value: 'waiting', label: 'Ждёт нормы' },
  { value: 'frozen', label: 'Заморожено' },
];

export const TransactionList = ({ transactions, pageSize = 8 }: { transactions: Transaction[]; pageSize?: number }) => {
  const [status, setStatus] = useState<TransactionStatus | 'all'>('all');
  const [limit, setLimit] = useState(pageSize);
  const list = useMemo(() => filterTransactions(transactions, status), [transactions, status]);

  return (
    <div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => {
              setStatus(f.value);
              setLimit(pageSize);
            }}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors',
              status === f.value ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-muted hover:text-white',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line py-8 text-center">
          <Receipt className="h-7 w-7 text-muted" />
          <p className="mt-2 text-sm text-muted">Начислений пока нет</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-line bg-card">
          {list.slice(0, limit).map((t, i) => (
            <div key={t.id} className={cn('flex items-center gap-3 px-4 py-3', i > 0 && 'border-t border-white/5')}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-profit/10 text-profit">
                {t.kind === 'network' ? <Users className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.offerTitle}</p>
                <p className="truncate text-[11px] text-muted">
                  {t.kind === 'network' && `Команда: ${t.sellerName} · `}
                  {formatDateTime(t.createdAt)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-num text-sm font-extrabold text-profit">+{formatMoney(t.amount)}</p>
                <StatusBadge status={t.status} />
              </div>
            </div>
          ))}
          {list.length > limit && (
            <button onClick={() => setLimit((l) => l + pageSize)} className="w-full border-t border-white/5 py-3 text-sm font-bold text-cyan hover:bg-white/5">
              Показать ещё ({list.length - limit})
            </button>
          )}
        </div>
      )}
    </div>
  );
};
