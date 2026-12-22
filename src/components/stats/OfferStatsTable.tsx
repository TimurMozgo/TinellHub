import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getOffer } from '@/data/offers';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import type { OfferStatsRow } from '@/types';
import { CategoryIcon } from '../ui/CategoryIcon';

export const OfferStatsTable = ({ rows }: { rows: OfferStatsRow[] }) => (
  <div className="overflow-hidden rounded-3xl border border-line bg-card">
    <div className="grid grid-cols-[minmax(0,1fr)_40px_40px_auto] gap-2 border-b border-white/5 px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">
      <span>Оффер</span>
      <span className="text-right">Клики</span>
      <span className="text-right">Лиды</span>
      <span className="text-right">Доход</span>
    </div>
    {rows.map((r, i) => {
      const offer = getOffer(r.offerId);
      return (
        <Link
          key={r.offerId}
          to={`/stats/${r.offerId}`}
          className={cn('grid grid-cols-[minmax(0,1fr)_40px_40px_auto] items-center gap-2 px-4 py-3 transition-colors hover:bg-white/5', i > 0 && 'border-t border-white/5')}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {offer && (
              <span className="hidden min-[400px]:block">
                <CategoryIcon category={offer.category} size="sm" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{r.title}</span>
              <span className="text-[11px] text-muted">
                CR {formatPercent(r.cr)}
              </span>
            </span>
          </span>
          <span className="text-right font-num text-sm font-bold">{formatNumber(r.clicks)}</span>
          <span className="text-right font-num text-sm font-bold">{formatNumber(r.conversions)}</span>
          <span className="flex items-center justify-end gap-1 font-num text-sm font-extrabold text-profit">
            {formatMoney(r.earned)}
            <ChevronRight className="h-3.5 w-3.5 text-muted" />
          </span>
        </Link>
      );
    })}
  </div>
);
