import { Banknote, CalendarClock, Phone, UserRound, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BookingStatusBadge } from '@/components/ui/Badges';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CURRENCY } from '@/data/config';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney } from '@/lib/format';
import { isToday } from '@/services/bookings';
import type { Booking } from '@/types';
import { SurveyAnswers } from './SurveyAnswers';

export const BusinessBookingCard = ({
  b,
  busy,
  onAct,
  onProof,
  children,
}: {
  b: Booking;
  busy: boolean;
  onAct: (b: Booking, kind: 'prepay' | 'complete', amount?: number) => void;
  onProof: (src: string) => void;
  /** Дополнение снизу карточки: у админа — расхождения и раскладка комиссии */
  children?: ReactNode;
}) => {
  const [amount, setAmount] = useState(String(b.total));
  const today = isToday(b.visitAt);
  return (
    <Card className="animate-fadeUp">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-num text-[19px] font-extrabold tracking-wide text-cyan">{b.number}</span>
            <BookingStatusBadge status={b.status} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] font-bold">
            <UserRound className="h-4 w-4 text-muted" /> {b.clientName}
          </p>
          <a href={`tel:${b.clientPhone.replace(/[^\d+]/g, '')}`} className="mt-0.5 flex items-center gap-1.5 text-sm text-white/80">
            <Phone className="h-4 w-4 text-muted" /> {b.clientPhone}
          </a>
          <p className={cn('mt-0.5 flex items-center gap-1.5 text-sm', today ? 'font-bold text-warn' : 'text-white/80')}>
            <CalendarClock className="h-4 w-4 text-muted" /> {today ? 'Сегодня, ' : ''}
            {formatDateTime(b.visitAt)}
          </p>
        </div>
        {b.prepaymentProof && (
          <button onClick={() => onProof(b.prepaymentProof!)} className="shrink-0" aria-label="Открыть скриншот предоплаты">
            <img src={b.prepaymentProof} alt="" className="h-[84px] w-16 rounded-xl border border-line object-cover" />
            <span className="mt-1 block text-[10px] font-semibold text-muted">Скрин</span>
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-bg/70 p-2 text-center">
        <Stat label="Предоплата" value={formatMoney(b.prepayment)} />
        <Stat label={b.status === 'done' ? 'Итог' : 'Сумма'} value={formatMoney(b.finalAmount ?? b.total)} />
        <Stat label="Промоутер" value={b.promoterName.split(' ')[0]} />
      </div>
      {b.comment && <p className="mt-2 text-xs text-muted">Комментарий: {b.comment}</p>}

      {b.status === 'waiting' && (
        <Button className="mt-3" block variant="primary" loading={busy} icon={<Wallet className="h-4 w-4" />} onClick={() => onAct(b, 'prepay')}>
          Предоплата получена
        </Button>
      )}
      {b.status === 'in_work' && (
        <div className="mt-3 grid grid-cols-[112px_1fr] gap-2">
          <label className="flex h-11 items-center gap-1 rounded-2xl border border-line bg-bg px-3">
            <input
              value={amount}
              inputMode="numeric"
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              className="w-full bg-transparent font-num text-[15px] font-bold text-white outline-none"
              aria-label="Итоговая сумма"
            />
            <span className="text-sm text-muted">{CURRENCY.symbol}</span>
          </label>
          <Button variant="success" disabled={!Number(amount)} className="px-2 text-[12.5px] leading-tight" loading={busy} icon={<Banknote className="h-4 w-4" />} onClick={() => onAct(b, 'complete', Number(amount))}>
            Клиент приехал, доплатил
          </Button>
        </div>
      )}
      {b.status === 'done' && b.completedAt && (
        <p className="mt-3 text-xs text-muted">
          Завершено {formatDateTime(b.completedAt)} · комиссия промоутера {formatMoney(b.commission ?? 0)}
        </p>
      )}
      <SurveyAnswers b={b} />
      {children}
    </Card>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 py-1">
    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</p>
    <p className="mt-0.5 truncate font-num text-[13px] font-extrabold">{value}</p>
  </div>
);
