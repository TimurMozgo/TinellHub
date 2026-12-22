import { Loader2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { BookingSteps } from '@/components/bookings/BookingSteps';
import { SurveyCard } from '@/components/bookings/SurveyCard';
import { BookingStatusBadge } from '@/components/ui/Badges';
import { Card } from '@/components/ui/Card';
import { formatDateTime, formatMoney } from '@/lib/format';
import { usePolled } from '@/lib/useBookingsPoll';
import { api } from '@/services/api';
import { ClientShell } from './ClientBookingPage';

/** Статус заявки для клиента: номер, который он называет партнёру, и общая шкала статусов */
export const BookingStatusPage = () => {
  const { number = '' } = useParams();
  const { value, error, refresh } = usePolled(() => api.bookings.get(number), [number]);
  const b = value?.booking;

  if (error && !b) {
    return (
      <ClientShell>
        <Card className="mt-10 text-center">
          <p className="text-lg font-bold">Заявка не найдена</p>
          <p className="mt-1 text-sm text-muted">Проверьте номер заявки</p>
        </Card>
      </ClientShell>
    );
  }
  if (!b) {
    return (
      <ClientShell>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-cyan" />
        </div>
      </ClientShell>
    );
  }

  const rest = Math.max(0, (b.finalAmount ?? b.total) - b.prepayment);

  return (
    <ClientShell>
      <p className="text-sm font-semibold text-muted">{b.offerTitle}</p>
      <h1 className="mt-1 text-[24px] font-extrabold leading-tight">Ваша заявка</h1>

      <Card className="mt-4 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Номер заявки</p>
        <p className="mt-1 font-num text-[40px] font-extrabold tracking-wide text-cyan">{b.number}</p>
        <p className="mt-1 text-xs text-muted">Назовите этот номер на месте или сохраните скриншот экрана</p>
        <div className="mt-3 flex justify-center">
          <BookingStatusBadge status={b.status} className="px-3 py-1 text-xs" />
        </div>
      </Card>

      <SurveyCard b={b} promoterRef={value.ref} onChange={refresh} />

      <Card className="mt-3">
        <BookingSteps status={b.status} />
      </Card>

      <Card className="mt-3 space-y-2 text-sm">
        <Row label="Запись" value={formatDateTime(b.visitAt)} />
        <Row label="Имя" value={b.clientName} />
        <Row label="Предоплата" value={formatMoney(b.prepayment)} />
        <Row label={b.status === 'done' ? 'Оплачено на месте' : 'Остаток на месте'} value={formatMoney(rest)} />
      </Card>
      <p className="mt-4 text-center text-xs text-muted">Статус обновляется автоматически</p>
    </ClientShell>
  );
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3">
    <span className="text-muted">{label}</span>
    <span className="text-right font-semibold">{value}</span>
  </div>
);
