import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { BookingStatus } from '@/types';

const STEPS: { status: BookingStatus; title: string; text: string }[] = [
  { status: 'waiting', title: 'Ожидание', text: 'Партнёр сверяет поступление предоплаты' },
  { status: 'in_work', title: 'В работе', text: 'Предоплата получена, ждём вас в назначенное время' },
  { status: 'done', title: 'Завершено', text: 'Вы приехали и внесли остаток' },
];

const order: BookingStatus[] = ['waiting', 'in_work', 'done'];

/** Шкала статусов заявки: одна и та же у клиента, промоутера и партнёра */
export const BookingSteps = ({ status, compact }: { status: BookingStatus; compact?: boolean }) => {
  const current = order.indexOf(status);
  if (compact) {
    return (
      <div className="flex items-center gap-1.5">
        {STEPS.map((s, i) => (
          <div key={s.status} className="flex flex-1 flex-col gap-1">
            <span className={cn('h-1.5 rounded-full', i <= current ? (status === 'done' ? 'bg-profit' : 'bg-cyan') : 'bg-white/10')} />
            <span className={cn('text-[10px] font-semibold', i <= current ? 'text-white/80' : 'text-muted/70')}>{s.title}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <ol className="space-y-0">
      {STEPS.map((s, i) => {
        const done = i < current || status === 'done';
        const active = i === current && status !== 'done';
        return (
          <li key={s.status} className="relative flex gap-3 pb-5 last:pb-0">
            {i < STEPS.length - 1 && (
              <span className={cn('absolute left-[13px] top-7 h-[calc(100%-24px)] w-0.5', i < current ? 'bg-cyan/60' : 'bg-white/10')} />
            )}
            <span
              className={cn(
                'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold',
                done && 'border-profit/50 bg-profit/15 text-profit',
                active && 'border-cyan bg-cyan/15 text-cyan shadow-glow',
                !done && !active && 'border-line bg-card2 text-muted',
              )}
            >
              {done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <div className="pt-0.5">
              <p className={cn('text-sm font-bold', !done && !active && 'text-muted')}>{s.title}</p>
              <p className="text-xs text-muted">{s.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
