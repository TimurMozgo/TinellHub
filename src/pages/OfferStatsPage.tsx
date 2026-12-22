import { sellerPercent } from '@/services/calc';
import { Bookmark, MousePointerClick, Percent, Target, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { EarningsChart } from '@/components/stats/EarningsChart';
import { TransactionList } from '@/components/stats/TransactionList';
import { CommissionBadge } from '@/components/ui/Badges';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { CopyField } from '@/components/ui/CopyField';
import { KpiCard } from '@/components/ui/KpiCard';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { getOffer } from '@/data/offers';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { chartSeries, computeKpi } from '@/services/stats';
import { useAppStore } from '@/store/appStore';
import type { Period } from '@/types';
import { PERIODS } from '@/components/profile/StatsPanel';

export const OfferStatsPage = () => {
  const { offerId = '' } = useParams();
  const offer = getOffer(offerId);
  const { data, toggleSave } = useAppStore();
  const [period, setPeriod] = useState<Period>('30d');

  const kpi = useMemo(() => (data ? computeKpi(data, offerId) : null), [data, offerId]);
  const series = useMemo(() => (data ? chartSeries(data, period, offerId) : []), [data, period, offerId]);
  const transactions = useMemo(() => data?.transactions.filter((t) => t.offerId === offerId && t.kind === 'sale') ?? [], [data, offerId]);

  if (!offer) return <Navigate to="/stats" replace />;
  const saved = data?.savedOffers.find((s) => s.offerId === offerId);

  return (
    <div>
      <PageHeader back title={offer.title} subtitle="Детальная статистика" />
      {!data || !kpi ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      ) : (
        <div className="space-y-5">
          <Card className="flex items-center gap-3">
            <CategoryIcon category={offer.category} size="lg" />
            <div className="flex-1">
              <p className="text-xs uppercase tracking-wider text-muted">{offer.category}</p>
              <p className="font-num text-2xl font-extrabold text-profit">{formatMoney(kpi.totalEarnings)}</p>
              <p className="text-xs text-muted">заработано всего</p>
            </div>
            <CommissionBadge percent={sellerPercent(offer)} />
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <KpiCard label="Переходы" value={formatNumber(kpi.clicks)} icon={<MousePointerClick className="h-4 w-4" />} />
            <KpiCard label="Заявки" value={formatNumber(kpi.conversions)} icon={<Target className="h-4 w-4" />} accent="electric" />
            <KpiCard label="CR" value={formatPercent(kpi.cr, 2)} icon={<Percent className="h-4 w-4" />} accent="warn" />
            <KpiCard label="За месяц" value={formatMoney(kpi.monthEarnings)} icon={<Wallet className="h-4 w-4" />} accent="profit" />
          </div>

          <Card>
            <p className="mb-3 text-sm font-bold">Динамика заработка</p>
            <Segmented value={period} onChange={setPeriod} options={PERIODS} className="mb-3" />
            <EarningsChart data={series} height={180} />
          </Card>

          {saved ? (
            <Card className="space-y-2.5">
              <CopyField label="Ваша ссылка на мини-апку" value={saved.personalRefLink} />
            </Card>
          ) : (
            offer.isActive && (
              <Button block size="lg" icon={<Bookmark className="h-5 w-5" />} onClick={() => toggleSave(offer.id)}>
                Сохранить и получить ссылку
              </Button>
            )
          )}

          <section>
            <h2 className="mb-3 text-lg font-bold">Начисления по офферу</h2>
            <TransactionList transactions={transactions} pageSize={6} />
          </section>
        </div>
      )}
    </div>
  );
};
