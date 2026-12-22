import { AlertTriangle, Check } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { CAREER_RULES } from '@/data/config';
import { getRank, planText, ROLE_ORDER, roleIndex } from '@/data/ranks';
import { cn } from '@/lib/cn';
import type { CareerStatus } from '@/types';

const lower = (role: 'leader' | 'manager') => getRank(ROLE_ORDER[roleIndex(role) - 1]).title;

/** Месячный план Лидера и Менеджера: что сделать, чтобы удержать или вернуть ранг */
export const PlanCard = ({ plan }: { plan: NonNullable<CareerStatus['plan']> }) => {
  const now = new Date();
  const month = now.toLocaleDateString('ru-RU', { month: 'long' });
  const nextFirst = new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const title = getRank(plan.role).title;
  const lastChance = plan.mode === 'keep' && !plan.done && !plan.justPromoted && plan.missed + 1 >= CAREER_RULES.graceMonths;

  const note =
    plan.mode === 'return'
      ? `Выполните все пункты за один месяц, и ранг ${title} вернётся сразу.`
      : plan.justPromoted
        ? `Ранг получен в этом месяце. План начнёт действовать с ${nextFirst}.`
        : plan.done
          ? 'План выполнен, ранг за вами.'
          : lastChance
            ? `Прошлый месяц закрыт без плана. Если не выполнить и этот, с ${nextFirst} ранг станет «${lower(plan.role)}».`
            : 'Нужно выполнить все пункты до конца месяца.';

  return (
    <Card className={cn(lastChance && 'border-warn/40 bg-warn/[0.05]', plan.mode === 'keep' && plan.done && 'border-profit/30')}>
      <h2 className="text-base font-bold">{plan.mode === 'keep' ? `План на ${month}` : `Как вернуть ранг ${title}`}</h2>
      <ul className="mt-3 space-y-3">
        {plan.items.map((i) => {
          const ok = i.value >= i.target;
          return (
            <li key={i.id}>
              <div className="mb-1.5 flex items-start justify-between gap-3 text-[13px]">
                <span className="leading-snug">{planText(plan.role, i.id)}</span>
                <span className={cn('flex shrink-0 items-center gap-1 font-num font-extrabold', ok ? 'text-profit' : 'text-white')}>
                  {ok && <Check className="h-3.5 w-3.5" />}
                  {i.value} из {i.target}
                </span>
              </div>
              <ProgressBar value={i.target ? (i.value / i.target) * 100 : 100} color={ok ? 'profit' : 'cyan'} className="h-1.5" />
            </li>
          );
        })}
      </ul>
      <p className={cn('mt-3 flex gap-2 text-[12px] leading-snug', lastChance ? 'font-semibold text-warn' : 'text-muted')}>
        {lastChance && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
        {note}
      </p>
    </Card>
  );
};
