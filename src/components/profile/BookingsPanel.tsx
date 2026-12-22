import { CalendarClock, ClipboardList, Store } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SurveyAnswers } from '@/components/bookings/SurveyAnswers';
import { BookingSteps } from '@/components/bookings/BookingSteps';
import { BookingStatusBadge } from '@/components/ui/Badges';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney, plural } from '@/lib/format';
import { usePolled } from '@/lib/useBookingsPoll';
import { api } from '@/services/api';
import { expectedCommission } from '@/services/bookings';
import { useAppStore } from '@/store/appStore';
import type { BookingStatus } from '@/types';

const FILTERS: { value: BookingStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'waiting', label: 'Ожидание' },
  { value: 'in_work', label: 'В работе' },
  { value: 'done', label: 'Завершено' },
];

/** Заявки клиентов промоутера: те же статусы, что видят клиент и партнёр */
export const BookingsPanel = () => {
  const [filter, setFilter] = useState<BookingStatus | 'all'>('all');
  const { value: all } = usePolled(() => api.bookings.mine(), []);

  const alerts = useAppStore((st) => st.data?.alerts.length ?? 0);
  const markSeen = useAppStore((st) => st.markAlertsSeen);

  // список открыт — значит, новое увидели, точка в меню гаснет
  useEffect(() => {
    if (all && alerts) markSeen();
  }, [all, alerts, markSeen]);

  const list = useMemo(() => (all ?? []).filter((b) => filter === 'all' || b.status === filter), [all, filter]);
  const expected = (all ?? []).filter((b) => b.status !== 'done').reduce((s, b) => s + expectedCommission(b), 0);
  const confirmed = (all ?? []).filter((b) => b.status === 'done').reduce((s, b) => s + (b.commission ?? 0), 0);

  return (
    <div>
      <p className="mb-3 text-sm text-muted">{all ? `${all.length} ${plural(all.length, ['заявка', 'заявки', 'заявок'])} по вашим ссылкам` : 'Загрузка…'}</p>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card className="p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Ожидается</p>
          <p className="mt-1 font-num text-lg font-extrabold text-warn">{formatMoney(expected)}</p>
          <p className="text-[11px] text-muted">по заявкам в процессе</p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Подтверждено</p>
          <p className="mt-1 font-num text-lg font-extrabold text-profit">{formatMoney(confirmed)}</p>
          <p className="text-[11px] text-muted">клиент приехал и доплатил</p>
        </Card>
      </div>

      <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors',
              filter === f.value ? 'border-cyan/50 bg-cyan/15 text-cyan' : 'border-line bg-card text-muted hover:text-white',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!all ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <CardSkeleton key={i} lines={3} />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-9 w-9" />}
          title="Заявок пока нет"
          text="Когда клиент запишется по вашей ссылке и внесёт предоплату, заявка появится здесь"
        />
      ) : (
        <div className="space-y-3">
          {list.map((b) => (
            <Card key={b.id} className="animate-fadeUp">
              <div className="flex items-center gap-2">
                <span className="font-num text-[17px] font-extrabold tracking-wide text-cyan">{b.number}</span>
                <BookingStatusBadge status={b.status} />
                <span className={cn('ml-auto font-num text-[15px] font-extrabold', b.status === 'done' ? 'text-profit' : 'text-white/60')}>
                  {b.status === 'done' ? '+' : '≈'}
                  {formatMoney(expectedCommission(b))}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-semibold">{b.clientName}</p>
              <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <Store className="h-3.5 w-3.5" /> {b.offerTitle}
                </span>
                <span className="flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(b.visitAt)}
                </span>
              </div>
              <div className="mt-3">
                <BookingSteps status={b.status} compact />
              </div>
              <SurveyAnswers b={b} />
            </Card>
          ))}
        </div>
      )}

      <p className="mt-6 text-center text-xs text-muted">Статусы меняет партнёр в своём кабинете, а на опрос отвечает клиент после визита.</p>
    </div>
  );
};
