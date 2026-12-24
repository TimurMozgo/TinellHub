import { AlertTriangle, CheckCheck, LogOut, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { OffersTab } from '@/components/admin/OffersTab';
import { TagsTab } from '@/components/admin/TagsTab';
import { BusinessBookingCard } from '@/components/bookings/BusinessBookingCard';
import { ProofViewer } from '@/components/bookings/ProofViewer';
import { TeamList } from '@/components/career/TeamList';
import { TransactionList } from '@/components/stats/TransactionList';
import { Avatar } from '@/components/ui/Avatar';
import { PayoutStatusBadge, RankBadge } from '@/components/ui/Badges';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney, formatNumber, plural } from '@/lib/format';
import { useBookingActions } from '@/lib/useBookingActions';
import { usePolled } from '@/lib/useBookingsPoll';
import { api } from '@/services/api';
import { matchesBookingQuery } from '@/services/bookings';
import type { BookingSplit } from '@/services/ledger';
import { bookingIssues, needsReview } from '@/services/survey';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import type { Booking, Payout } from '@/types';

type Tab = 'summary' | 'payouts' | 'review' | 'bookings' | 'offers' | 'tags' | 'people';

/** Кабинет администратора платформы: офферы, метки, заявки, промоутеры и выплаты */
export const AdminPage = () => {
  const { logout } = useAuthStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('summary');
  const { value: summary } = usePolled(() => api.admin.summary(), []);
  const loadOffers = useAppStore((s) => s.loadOffers);
  // каталог нужен и на других вкладках: фильтр заявок, расчёт комиссии
  useEffect(() => void loadOffers(), [loadOffers]);

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'summary', label: 'Сводка' },
    { value: 'payouts', label: 'Выплаты', count: summary?.payoutsWaiting },
    { value: 'review', label: 'Проверить', count: summary?.review },
    { value: 'bookings', label: 'Заявки' },
    { value: 'offers', label: 'Офферы' },
    { value: 'tags', label: 'Метки' },
    { value: 'people', label: 'Промоутеры' },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-[430px] px-4 pb-10 pt-[max(16px,env(safe-area-inset-top))]">
      <Logo className="mb-3" />
      <header className="mb-4 flex items-center gap-3 pt-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight">Администратор</h1>
          <p className="text-sm text-muted">Офферы, метки, промоутеры и выплаты</p>
        </div>
        <button
          onClick={async () => {
            await logout();
            navigate('/admin/login', { replace: true });
          }}
          className="flex h-10 w-10 items-center justify-center press surface rounded-2xl text-muted hover:text-white"
          aria-label="Выйти"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {tabs.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors',
              tab === t.value ? 'border-cyan/50 bg-cyan/15 text-cyan' : 'border-line bg-card text-muted hover:text-white',
            )}
          >
            {t.label}
            {!!t.count && <span className="rounded-full bg-warn/20 px-1.5 font-num text-[11px] text-warn">{t.count}</span>}
          </button>
        ))}
      </div>
      {tab === 'summary' &&
        (summary ? (
          <div className="space-y-3">
            <Card>
              <p className="text-sm font-semibold text-muted">Комиссия со всех продаж</p>
              <p className="mt-1 font-num text-[32px] font-extrabold leading-none tracking-tight">{formatMoney(summary.pool)}</p>
              <p className="mt-2 text-xs text-muted">
                {formatNumber(summary.salesCount)} {plural(summary.salesCount, ['продажа', 'продажи', 'продаж'])} на {formatMoney(summary.turnover)}
              </p>
            </Card>
            <Card className="space-y-2.5 text-sm">
              <Row label="Промоутерам за свои продажи" value={formatMoney(summary.sellers)} />
              <Row label="Лидерам и Менеджерам" value={formatMoney(summary.network)} />
              <Row label="Клиентам: кэшбэк и друзья" value={formatMoney(summary.clients)} />
              <Row label="Осталось платформе" value={formatMoney(summary.platform)} strong />
              <div className="border-t border-white/5 pt-2.5">
                <Row label="Итого" value={formatMoney(summary.pool)} strong />
              </div>
            </Card>
            <p className="px-1 text-[11px] leading-snug text-muted">
              Доход, который ждёт нормы продаж в этом месяце, пока учтён у платформы.
            </p>
          </div>
        ) : (
          <CardSkeleton lines={4} />
        ))}
      {tab === 'payouts' && <PayoutsTab />}
      {(tab === 'review' || tab === 'bookings') && <BookingsTab key={tab} onlyReview={tab === 'review'} />}
      {tab === 'offers' && <OffersTab />}
      {tab === 'tags' && <TagsTab />}
      {tab === 'people' && <PeopleTab />}
    </div>
  );
};

const PayoutsTab = () => {
  const { value: list, refresh } = usePolled(() => api.admin.payouts(), []);
  const [rejecting, setRejecting] = useState<Payout | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (p: Payout, action: () => Promise<unknown>, done: string) => {
    setBusy(p.id);
    try {
      await action();
      await refresh();
      toast.success(`${p.number}: ${done}`);
      setRejecting(null);
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!list) return <CardSkeleton lines={4} />;
  if (!list.length) return <EmptyState icon={<CheckCheck className="h-9 w-9" />} title="Выплат пока нет" text="Здесь появятся заявки промоутеров на вывод" />;
  return (
    <div className="space-y-3">
      {list.map((p) => (
        <Card key={p.id}>
          <div className="flex items-center justify-between gap-3">
            <p className="font-num text-xl font-extrabold">{formatMoney(p.amount)}</p>
            <PayoutStatusBadge status={p.status} />
          </div>
          <p className="mt-1 text-sm font-semibold">{p.userName}</p>
          <p className="mt-0.5 break-all font-num text-[13px] text-white/80">
            {p.method === 'card' ? `Карта ${p.requisites.replace(/(\d{4})(?=\d)/g, '$1 ')}` : p.requisites}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {p.number} · {formatDateTime(p.createdAt)}
          </p>
          {p.hasFrozen && (p.status === 'requested' || p.status === 'processing') && (
            <p className="mt-1.5 text-xs font-semibold text-warn">У промоутера есть замороженная метка. Проверьте её перед выплатой.</p>
          )}
          {p.reason && <p className="mt-1.5 text-xs text-danger">Причина: {p.reason}</p>}
          {(p.status === 'requested' || p.status === 'processing') && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {p.status === 'requested' ? (
                <Button loading={busy === p.id} className="px-2 text-sm" onClick={() => run(p, () => api.admin.takePayout(p.id), 'взята в обработку')}>
                  В обработку
                </Button>
              ) : (
                <Button variant="success" loading={busy === p.id} className="px-2 text-sm" onClick={() => run(p, () => api.admin.markPaid(p.id), 'выплачена')}>
                  Выплачено
                </Button>
              )}
              <Button
                variant="danger"
                disabled={busy === p.id}
                onClick={() => {
                  setReason('');
                  setRejecting(p);
                }}
              >
                Отклонить
              </Button>
            </div>
          )}
        </Card>
      ))}
      <BottomSheet open={!!rejecting} onClose={() => setRejecting(null)} title={`Отклонить ${rejecting?.number ?? ''}`}>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-muted">Причина, её увидит промоутер</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={200}
            className="w-full rounded-2xl border border-line bg-bg p-3 text-[15px] outline-none focus:border-cyan/60"
          />
        </label>
        <Button
          block
          variant="danger"
          className="mt-3"
          disabled={reason.trim().length < 3}
          loading={!!busy}
          onClick={() => rejecting && run(rejecting, () => api.admin.rejectPayout(rejecting.id, reason), 'отклонена, деньги вернулись на баланс')}
        >
          Отклонить и вернуть деньги на баланс
        </Button>
      </BottomSheet>
    </div>
  );
};

const BookingsTab = ({ onlyReview }: { onlyReview: boolean }) => {
  const { value: all, refresh } = usePolled(() => api.admin.bookings(), []);
  const { busy, act } = useBookingActions(refresh);
  const offers = useAppStore((s) => s.offers);
  const [offerId, setOfferId] = useState('');
  const [query, setQuery] = useState('');
  const [proof, setProof] = useState<string | null>(null);

  const list = useMemo(
    () =>
      (all ?? [])
        .filter(({ booking: b }) => (onlyReview ? needsReview(b) : (!offerId || b.offerId === offerId) && matchesBookingQuery(b, query)))
        .sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt)),
    [all, onlyReview, offerId, query],
  );

  const review = async (b: Booking) => {
    try {
      await api.admin.markReviewed(b.id);
      toast.success(`${b.number}: проверено`);
      await refresh();
    } catch (e) {
      toast.error('Не получилось', (e as Error).message);
    }
  };

  if (!all) return <CardSkeleton lines={4} />;
  return (
    <div className="space-y-3">
      {!onlyReview && all.length > 0 && (
        <>
          <p className="px-1 text-xs text-muted">Пока мини-аппы партнёров не подключены, статусы заявок отмечаете вы.</p>
          <select
            value={offerId}
            onChange={(e) => setOfferId(e.target.value)}
            aria-label="Бизнес"
            className="h-12 w-full rounded-2xl border border-line bg-card px-3 text-[15px] font-semibold text-white outline-none focus:border-cyan/60"
          >
            <option value="">Все бизнесы</option>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
          <div className="flex h-12 items-center gap-3 rounded-2xl border border-line bg-card px-4 focus-within:border-cyan/60">
            <Search className="h-5 w-5 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Номер, имя или телефон"
              aria-label="Поиск заявки"
              className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted/60"
            />
          </div>
        </>
      )}
      {!list.length && (
        <EmptyState
          icon={<CheckCheck className="h-9 w-9" />}
          title={onlyReview ? 'Расхождений нет' : all.length ? 'Заявок не нашлось' : 'Заявок пока нет'}
          text={onlyReview ? 'Сюда попадают заявки, где партнёр и клиент говорят разное' : all.length ? 'Измените бизнес или запрос' : 'Они появятся, когда клиенты начнут записываться по ссылкам промоутеров'}
        />
      )}
      {list.map(({ booking: b, split }) => (
        <BusinessBookingCard key={b.id} b={b} busy={busy === b.id} onAct={act} onProof={setProof}>
          <p className="mt-2 text-[11px] text-muted">
            {b.offerTitle} · промоутер {b.promoterName}
            {b.tagCode && <span className="block font-num">Метка {b.tagCode}</span>}
          </p>
          {needsReview(b) && (
            <div className="mt-3 rounded-2xl border border-warn/30 bg-warn/10 p-3">
              {bookingIssues(b).map((t) => (
                <p key={t} className="flex gap-2 text-[13px] font-semibold leading-snug text-warn">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t}
                </p>
              ))}
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => review(b)}>
                Разобрались
              </Button>
            </div>
          )}
          {split && <SplitDetails split={split} />}
        </BusinessBookingCard>
      ))}
      <ProofViewer src={proof} onClose={() => setProof(null)} />
    </div>
  );
};

const SplitDetails = ({ split }: { split: BookingSplit }) => (
  <details className="mt-3 rounded-2xl bg-bg/70 p-3 text-[12px]">
    <summary className="cursor-pointer font-bold text-cyan">Куда ушли {formatMoney(split.pool)}</summary>
    <div className="mt-2 space-y-1.5">
      {split.lines.map((l) => (
        <div key={l.id} className={cn('flex justify-between gap-3', !l.received && 'text-muted')}>
          <span>
            {l.title}, {l.percent.toLocaleString('ru-RU')}%<span className="block text-[11px] text-muted">{l.to}</span>
          </span>
          <span className="shrink-0 font-num font-bold">{formatMoney(l.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between border-t border-white/5 pt-1.5 font-bold">
        <span>Всего осталось платформе</span>
        <span className="font-num">{formatMoney(split.platformTotal)}</span>
      </div>
    </div>
  </details>
);

const PeopleTab = () => {
  const { value: list } = usePolled(() => api.admin.promoters(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!list) return <CardSkeleton lines={4} />;
  if (!list.length) return <EmptyState icon={<Users className="h-9 w-9" />} title="Промоутеров пока нет" text="Промоутер появится здесь после первого входа в хаб" />;
  return (
    <>
      <div className="divide-y divide-white/5 overflow-hidden surface rounded-3xl">
        {list.map((p) => (
          <button key={p.user.id} onClick={() => setOpenId(p.user.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/5">
            <Avatar name={p.user.name} photo={p.user.photoUrl} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{p.user.name}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted">
                {p.monthSales} прод. за месяц · пригласил(а) {p.teamSize}
                {p.mentorName && ` · от: ${p.mentorName}`}
              </p>
            </div>
            <RankBadge role={p.user.role} />
          </button>
        ))}
      </div>
      <PromoterSheet id={openId} onClose={() => setOpenId(null)} />
    </>
  );
};

const PromoterSheet = ({ id, onClose }: { id: string | null; onClose: () => void }) => {
  const { value } = usePolled(() => (id ? api.admin.promoter(id) : Promise.resolve(null)), [id]);
  return (
    <BottomSheet open={!!id} onClose={onClose} title={value?.user.name ?? 'Промоутер'}>
      {value && (
        <div className="space-y-5">
          <Card className="space-y-2.5 text-sm">
            <Row label="Ранг" value={<RankBadge role={value.data.career.role} />} />
            <Row label="Заработано" value={formatMoney(value.data.balance.earned)} />
            <Row label="Доступно к выводу" value={formatMoney(value.data.balance.available)} />
            {value.data.balance.frozen > 0 && <Row label="Заморожено" value={formatMoney(value.data.balance.frozen)} />}
            <Row label="Выплачено" value={formatMoney(value.data.balance.paid)} />
          </Card>
          <div>
            <h3 className="mb-2 font-bold">Команда</h3>
            <TeamList team={value.data.team} myRole={value.data.career.role} />
          </div>
          <div>
            <h3 className="mb-2 font-bold">Начисления</h3>
            <TransactionList transactions={value.data.transactions} pageSize={5} />
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

const Row = ({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) => (
  <div className="flex items-center justify-between gap-3">
    <span className={cn(strong ? 'font-bold' : 'text-muted')}>{label}</span>
    <span className={cn('shrink-0 font-num', strong ? 'font-extrabold' : 'font-bold')}>{value}</span>
  </div>
);
