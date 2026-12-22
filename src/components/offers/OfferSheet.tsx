import { BookmarkCheck, Bookmark, Clock, MapPin, Wallet } from 'lucide-react';
import { formatMoney } from '@/lib/format';
import { commissionFor, sellerPercent } from '@/services/calc';
import type { Offer } from '@/types';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { OfferImage } from './OfferImage';
import { CategoryIcon } from '../ui/CategoryIcon';
import { CommissionBadge } from '../ui/Badges';

interface Props {
  offer: Offer | null;
  open: boolean;
  saved: boolean;
  onClose: () => void;
  onToggle: () => void;
}

export const OfferSheet = ({ offer, open, saved, onClose, onToggle }: Props) => {
  if (!offer) return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;

  const pct = sellerPercent(offer);

  return (
    <BottomSheet open={open} onClose={onClose} title={offer.title}>
      <OfferImage src={offer.imageUrl} alt={offer.title} className="mb-4 aspect-[16/9] rounded-2xl" />
      <div className="flex items-center gap-3">
        <CategoryIcon category={offer.category} size="lg" />
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{offer.category}</p>
          <p className="mt-1 text-[13px] font-semibold">Ваша ставка за {offer.payoutType === 'sale' ? 'продажу' : 'лид'}</p>
        </div>
        <CommissionBadge percent={pct} size="lg" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-bg/60 px-4 py-3">
          <p className="text-[11px] font-semibold text-muted">Стоимость</p>
          <p className="mt-0.5 font-num text-lg font-bold">{formatMoney(offer.price)}</p>
        </div>
        <div className="rounded-2xl bg-bg/60 px-4 py-3">
          <p className="text-[11px] font-semibold text-muted">Вы получите</p>
          <p className="mt-0.5 font-num text-lg font-extrabold text-profit">≈ {formatMoney(commissionFor(offer))}</p>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-white/85">{offer.description}</p>

      <div className="mt-4 space-y-2.5 rounded-2xl border border-line bg-bg/60 p-4 text-sm">
        <p className="flex gap-2.5"><Wallet className="h-4 w-4 shrink-0 text-cyan" /> <span className="text-white/85">{offer.terms}</span></p>
        <p className="flex gap-2.5"><Clock className="h-4 w-4 shrink-0 text-cyan" /> <span className="text-white/85">Удержание: {offer.holdDays} дн. после продажи, затем можно вывести</span></p>
        {offer.geo && <p className="flex gap-2.5"><MapPin className="h-4 w-4 shrink-0 text-cyan" /> <span className="text-white/85">{offer.geo}</span></p>}
      </div>

      <div className="mt-5">
        {!offer.isActive ? (
          <Button block size="lg" variant="secondary" disabled>Оффер приостановлен</Button>
        ) : (
          <Button block size="lg" variant={saved ? 'success' : 'primary'} onClick={onToggle} icon={saved ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}>
            {saved ? 'Сохранено' : 'Сохранить'}
          </Button>
        )}
      </div>
    </BottomSheet>
  );
};
