import { Bookmark, BookmarkCheck, PauseCircle } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { commissionFor, sellerPercent } from '@/services/calc';
import type { Offer } from '@/types';
import { OfferImage } from './OfferImage';
import { CategoryIcon } from '../ui/CategoryIcon';
import { CommissionBadge } from '../ui/Badges';

interface Props {
  offer: Offer;
  saved: boolean;
  onToggle: () => void;
  onOpen: () => void;
  /** Метка для обучения */
  tour?: string;
}

export const OfferCard = ({ offer, saved, onToggle, onOpen, tour }: Props) => {
  const [pop, setPop] = useState(false);

  const handleToggle = () => {
    setPop(true);
    setTimeout(() => setPop(false), 350);
    onToggle();
  };

  return (
    <article
      data-tour={tour}
      className={cn(
        'group relative overflow-hidden rounded-3xl border bg-card p-4 transition-all duration-300',
        saved ? 'border-profit/40 shadow-glowGreen' : 'border-line',
        !offer.isActive && 'opacity-70',
      )}
    >
      {offer.imageUrl && (
        <button onClick={onOpen} className="-mx-4 -mt-4 mb-4 block w-[calc(100%+2rem)]" aria-label={`Открыть ${offer.title}`}>
          <OfferImage src={offer.imageUrl} alt="" className="aspect-[16/9]" />
        </button>
      )}
      <button onClick={onOpen} className="flex w-full items-start gap-3 text-left">
        <CategoryIcon category={offer.category} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{offer.category}</p>
          <h3 className="mt-0.5 truncate text-[17px] font-bold">{offer.title}</h3>
          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{offer.custom || offer.edited ? offer.description : offer.terms}</p>
        </div>
        <CommissionBadge percent={sellerPercent(offer)} />
      </button>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-bg/70 px-3 py-2">
          <p className="text-[10.5px] font-semibold text-muted">Стоимость</p>
          <p className="font-num text-[15px] font-bold">{formatMoney(offer.price)}</p>
        </div>
        <div className="rounded-2xl bg-bg/70 px-3 py-2">
          <p className="text-[10.5px] font-semibold text-muted">{offer.payoutType === 'sale' ? 'Выплата за продажу' : 'Выплата за лид'}</p>
          <p className="font-num text-[15px] font-bold text-profit">≈ {formatMoney(commissionFor(offer))}</p>
        </div>
      </div>

      {!offer.isActive ? (
        <div className="mt-3 flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 text-sm font-semibold text-muted">
          <PauseCircle className="h-4 w-4" /> Оффер приостановлен
        </div>
      ) : (
        <button
          onClick={handleToggle}
          aria-pressed={saved}
          className={cn(
            'mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-all duration-300 active:scale-[0.98]',
            saved ? 'border border-profit/50 bg-profit/10 text-profit' : 'bg-gradient-to-r from-cyan to-electric text-bg',
          )}
        >
          <span className={cn(pop && 'animate-pop')}>
            {saved ? <BookmarkCheck className="h-[18px] w-[18px]" /> : <Bookmark className="h-[18px] w-[18px]" />}
          </span>
          {saved ? 'Сохранено' : 'Сохранить'}
        </button>
      )}
    </article>
  );
};
