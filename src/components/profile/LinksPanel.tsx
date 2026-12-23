import { Link2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LinkRules } from '@/components/links/LinkRules';
import { TagLink } from '@/components/links/TagLink';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { getOffer } from '@/data/offers';
import { formatNumber } from '@/lib/format';
import { useAppStore } from '@/store/appStore';

/** «Мои ссылки»: личная метка на каждый сохранённый оффер, её статус и правила */
export const LinksPanel = () => {
  const data = useAppStore((s) => s.data);
  const navigate = useNavigate();
  if (!data) return <CardSkeleton lines={4} />;
  return (
    <div>
      <p className="mb-3 text-sm leading-snug text-muted">На каждый оффер у вас своя ссылка с личной меткой. По метке видно, что клиент пришёл от вас.</p>
      {data.savedOffers.length === 0 ? (
        <EmptyState
          icon={<Link2 className="h-9 w-9" />}
          title="Ссылок пока нет"
          text="Сохраните оффер, и для него появится ваша личная ссылка"
          action={<Button onClick={() => navigate('/offers', { replace: true })}>Выбрать оффер</Button>}
        />
      ) : (
        <div className="space-y-3">
          {data.savedOffers.map((s) => (
            <Card key={s.offerId} className="bg-bg/60">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="min-w-0 truncate font-bold">{getOffer(s.offerId)?.title ?? s.offerId}</h3>
                <p className="shrink-0 text-xs text-muted">
                  Клики {formatNumber(s.clicks)} · продажи {formatNumber(s.conversions)}
                </p>
              </div>
              <TagLink saved={s} />
            </Card>
          ))}
        </div>
      )}
      <h3 className="mb-3 mt-6 text-lg font-bold">Правила ссылок</h3>
      <LinkRules />
    </div>
  );
};
