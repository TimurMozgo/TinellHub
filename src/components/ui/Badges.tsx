import { Crown, Gem, GraduationCap, Rocket } from 'lucide-react';
import { getRank } from '@/data/ranks';
import { cn } from '@/lib/cn';
import { TAG_STATUS_LABEL } from '@/services/tags';
import type { BookingStatus, PayoutStatus, Role, TagStatus, TransactionStatus } from '@/types';

const statusMap: Record<TransactionStatus, { label: string; cls: string }> = {
  pending: { label: 'Удержание', cls: 'bg-warn/10 text-warn border-warn/30' },
  waiting: { label: `Ждёт нормы`, cls: 'bg-electric/10 text-[#6BA6FF] border-electric/30' },
  frozen: { label: 'Заморожено', cls: 'bg-danger/10 text-danger border-danger/30' },
  available: { label: 'Доступно', cls: 'bg-profit/10 text-profit border-profit/30' },
};

export const StatusBadge = ({ status }: { status: TransactionStatus }) => (
  <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold', statusMap[status].cls)}>
    {statusMap[status].label}
  </span>
);

const ROLE_ICONS: Record<string, typeof Rocket> = {
  promoter: Rocket,
  consultant: GraduationCap,
  leader: Gem,
  manager: Crown,
};

export const roleIcon = (role: Role, cls = 'h-3.5 w-3.5') => {
  const Icon = ROLE_ICONS[role] ?? Rocket;
  return <Icon className={cls} />;
};

const ROLE_COLORS: Record<string, string> = {
  promoter: 'border-cyan/40 bg-cyan/15 text-cyan',
  consultant: 'border-electric/40 bg-electric/10 text-[#6BA6FF]',
  leader: 'border-[#A78BFA]/40 bg-[#A78BFA]/10 text-[#C4B5FD]',
  manager: 'border-warn/40 bg-warn/10 text-warn',
};

export const RankBadge = ({ role, className }: { role: Role; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold', ROLE_COLORS[role] ?? ROLE_COLORS.promoter, className)}>
    {roleIcon(role)}
    {getRank(role).title}
  </span>
);

export const CommissionBadge = ({ percent, size = 'md' }: { percent: number; size?: 'md' | 'lg' }) => (
  <div
    className={cn(
      'flex shrink-0 items-baseline rounded-2xl border border-profit/40 bg-profit/10 font-num font-extrabold text-profit shadow-glowGreen',
      size === 'lg' ? 'px-4 py-2 text-3xl' : 'px-3 py-1.5 text-xl',
    )}
  >
    {percent}
    <span className={size === 'lg' ? 'text-lg' : 'text-sm'}>%</span>
  </div>
);

const bookingStatusMap: Record<BookingStatus, { label: string; cls: string }> = {
  waiting: { label: 'Ожидание', cls: 'bg-warn/10 text-warn border-warn/30' },
  in_work: { label: 'В работе', cls: 'bg-electric/10 text-[#6BA6FF] border-electric/30' },
  done: { label: 'Завершено', cls: 'bg-profit/10 text-profit border-profit/30' },
};

export const BookingStatusBadge = ({ status, className }: { status: BookingStatus; className?: string }) => (
  <span className={cn('inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold', bookingStatusMap[status].cls, className)}>
    {bookingStatusMap[status].label}
  </span>
);

export const PAYOUT_STATUS: Record<PayoutStatus, { label: string; cls: string }> = {
  requested: { label: 'Запрошена', cls: 'bg-warn/10 text-warn border-warn/30' },
  processing: { label: 'В обработке', cls: 'bg-electric/10 text-[#6BA6FF] border-electric/30' },
  paid: { label: 'Выплачена', cls: 'bg-profit/10 text-profit border-profit/30' },
  rejected: { label: 'Отклонена', cls: 'bg-danger/10 text-danger border-danger/30' },
};

export const PayoutStatusBadge = ({ status }: { status: PayoutStatus }) => (
  <span className={cn('inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold', PAYOUT_STATUS[status].cls)}>{PAYOUT_STATUS[status].label}</span>
);

const TAG_STATUS_CLS: Record<TagStatus, string> = {
  active: 'bg-profit/10 text-profit border-profit/30',
  paused: 'bg-warn/10 text-warn border-warn/30',
  blocked: 'bg-danger/10 text-danger border-danger/30',
};

export const TagStatusBadge = ({ status }: { status: TagStatus }) => (
  <span className={cn('inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold', TAG_STATUS_CLS[status])}>{TAG_STATUS_LABEL[status]}</span>
);
