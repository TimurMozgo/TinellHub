import { FolderOpen, LayoutGrid } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { SavedOfferCard } from './SavedOfferCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { getOffer } from '@/data/offers';
import { formatMoney, plural } from '@/lib/format';
import { useAppStore } from '@/store/appStore';

/** Сохранённые офферы с личными ссылками: своя вкладка в нижнем меню */
export const SavedOffers = () => {
  const { data, removeSaved } = useAppStore();
  const navigate = useNavigate();

  const items = useMemo(
    () =>
      (data?.savedOffers ?? [])
        .map((s) => ({ saved: s, offer: getOffer(s.offerId) }))
        .filter((x): x is { saved: typeof x.saved; offer: NonNullable<typeof x.offer> } => !!x.offer),
    [data],
  );
  const total = items.reduce((s, x) => s + x.saved.earned, 0);

  return (
    <div>
      {!data ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <CardSkeleton key={i} lines={5} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div data-tour="saved-empty">
          <EmptyState
            icon={<FolderOpen className="h-9 w-9" />}
            title="Пока ничего не сохранено"
            text="Сохраняйте офферы из каталога — здесь появятся ваши персональные ссылки и статистика"
            action={
              <Button onClick={() => navigate('/offers')} icon={<LayoutGrid className="h-4 w-4" />}>
                Перейти в каталог
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {items.length} {plural(items.length, ['оффер', 'оффера', 'офферов'])} · {formatMoney(total)} заработано
          </p>
          {items.map(({ saved, offer }) => (
            <SavedOfferCard key={offer.id} offer={offer} saved={saved} onRemove={() => removeSaved(offer.id)} />
          ))}
        </div>
      )}
    </div>
  );
};
