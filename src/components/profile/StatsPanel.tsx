import { Banknote, CalendarDays, MousePointerClick, Percent, RefreshCw, Target, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EarningsChart } from '@/components/stats/EarningsChart';
import { OfferStatsTable } from '@/components/stats/OfferStatsTable';
import { TransactionList } from '@/components/stats/TransactionList';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { Segmented } from '@/components/ui/Segmented';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { chartSeries, computeKpi, offerRows } from '@/services/stats';
import { useAppStore } from '@/store/appStore';
import type { Period } from '@/types';

export const PERIODS: { value: Period; label: string }[] = [
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: 'all', label: 'Всё время' },
];

const StatsSkeleton = () => (
  <div className="space-y-4">
    <Skeleton className="h-40 rounded-3xl" />
    <div className="grid grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-32 rounded-3xl" />
      ))}
    </div>
    <Skeleton className="h-64 rounded-3xl" />
  </div>
);

/** Статистика заработка: плашка в кабинете */
export const StatsPanel = () => {
  const { data, dataLoading, refreshing, refresh } = useAppStore();
  const [period, setPeriod] = useState<Period>('30d');

  const kpi = useMemo(() => (data ? computeKpi(data) : null), [data]);
  const series = useMemo(() => (data ? chartSeries(data, period) : []), [data, period]);
  const rows = useMemo(() => (data ? offerRows(data) : []), [data]);
  const periodTotal = series.reduce((s, p) => s + p.earned, 0);
  const delta = kpi && kpi.prevMonthEarnings > 0 ? ((kpi.monthEarnings - kpi.prevMonthEarnings) / kpi.prevMonthEarnings) * 100 : null;

  return (
    <div>
      {!data || !kpi || dataLoading ? (
        <StatsSkeleton />
      ) : (
        <div className="space-y-6">
          <section className="relative overflow-hidden surface rounded-3xl border-cyan/30 bg-gradient-to-br from-[#13344A] via-card to-[#101B38] p-5">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.2),transparent_70%)]" />
            <div className="relative flex items-center justify-between">
              <p className="text-sm font-semibold text-muted">Общий заработок</p>
              <button
                onClick={refresh}
                disabled={refreshing}
                className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-black/20 text-cyan transition-colors hover:border-cyan/40 disabled:opacity-60"
                aria-label="Обновить статистику"
              >
                <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
              </button>
            </div>
            <p className="mt-1 font-num text-[40px] font-extrabold leading-none tracking-tight">{formatMoney(kpi.totalEarnings)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-black/20 px-3 py-2">
                <p className="text-[11px] text-muted">Доступно к выводу</p>
                <p className="font-num font-bold text-profit">{formatMoney(data.balance.available)}</p>
              </div>
              <div className="rounded-2xl bg-black/20 px-3 py-2">
                <p className="text-[11px] text-muted">На удержании</p>
                <p className="font-num font-bold text-warn">{formatMoney(data.balance.pending)}</p>
              </div>
            </div>
            <Link to="/wallet" replace state={{ sheet: true }} className="relative mt-3 block">
              <Button block icon={<Banknote className="h-4 w-4" />}>
                Вывести деньги
              </Button>
            </Link>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <KpiCard label="Доход за месяц" value={formatMoney(kpi.monthEarnings)} icon={<CalendarDays className="h-4 w-4" />} accent="profit" delta={delta} sub="к прошлому месяцу" />
            <KpiCard label="Продажи" value={formatNumber(kpi.conversions)} icon={<Target className="h-4 w-4" />} accent="electric" sub={`${formatNumber(kpi.clicks)} переходов`} />
            <KpiCard label="Конверсия (CR)" value={formatPercent(kpi.cr, 2)} icon={<Percent className="h-4 w-4" />} accent="cyan" sub="продажи / переходы" />
            <KpiCard label="Средняя комиссия" value={formatMoney(kpi.avgCommission)} icon={<Wallet className="h-4 w-4" />} accent="warn" sub="за свою продажу" />
          </section>

          <Card>
            <div className="mb-3 flex items-end justify-between">
              <div>
                <p className="text-sm font-bold">Динамика заработка</p>
                <p className="font-num text-xl font-extrabold text-profit">{formatMoney(periodTotal)}</p>
              </div>
              <MousePointerClick className="h-4 w-4 text-muted" />
            </div>
            <Segmented value={period} onChange={setPeriod} options={PERIODS} className="mb-3" />
            <EarningsChart data={series} />
            {period === 'all' && <p className="mt-1 text-center text-[11px] text-muted">Данные сгруппированы по неделям</p>}
          </Card>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Статистика по офферам</h2>
              <Link to="/offers" className="text-sm font-bold text-cyan">
                Каталог
              </Link>
            </div>
            {rows.length ? (
              <OfferStatsTable rows={rows} />
            ) : (
              <Card className="text-center">
                <p className="text-sm text-muted">Сохраните оффер, чтобы начать получать переходы</p>
                <Link to="/offers" className="mt-3 inline-block">
                  <Button size="sm">Выбрать оффер</Button>
                </Link>
              </Card>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-bold">История начислений</h2>
            <TransactionList transactions={data.transactions} />
          </section>
        </div>
      )}
    </div>
  );
};
