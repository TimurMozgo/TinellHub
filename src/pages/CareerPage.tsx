import { Coins, ShoppingBag, Users } from 'lucide-react';
import { PlanCard } from '@/components/career/PlanCard';
import { InviteBlock } from '@/components/career/InviteBlock';
import { RankLadder } from '@/components/career/RankLadder';
import { TeamList } from '@/components/career/TeamList';
import { LinkRules } from '@/components/links/LinkRules';
import { PageHeader } from '@/components/layout/PageHeader';
import { roleIcon } from '@/components/ui/Badges';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { DEFAULT_POOL, sharePercent } from '@/data/config';
import { getRank, RANK_RULES, rankRule } from '@/data/ranks';
import { cn } from '@/lib/cn';
import { formatMoney, formatNumber } from '@/lib/format';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import type { Role } from '@/types';

const progressLabel = (role: Role, value: number, target: number): string => {
  const v = Math.min(value, target);
  if (role === 'consultant') return `${v} из ${target} продаж в этом месяце`;
  if (role === 'leader') return `${v} из ${target} приглашённых выполнили норму в этом месяце`;
  return `${v} из ${target} приглашённых стали Лидерами`;
};

export const CareerPage = () => {
  const user = useAuthStore((s) => s.user)!;
  const data = useAppStore((s) => s.data);

  if (!data) {
    return (
      <div>
        <PageHeader title="Карьера" subtitle="Ранги, команда и правила" />
        <div className="space-y-3">
          <Skeleton className="h-48 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      </div>
    );
  }

  const { career, team } = data;
  const rank = getRank(career.role);
  const netPct = career.role === 'leader' || career.role === 'manager' ? sharePercent(career.role, DEFAULT_POOL) : 0;
  const teamMonth = team.reduce((s, p) => s + p.monthIncome, 0);
  const { next } = career;

  return (
    <div>
      <PageHeader title="Карьера" subtitle="Ранги, команда и правила" />
      <div className="space-y-6">
        <section data-tour="rank" className="relative overflow-hidden surface rounded-3xl border-cyan/30 bg-gradient-to-br from-[#13344A] via-card to-[#101B38] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan/15 text-cyan shadow-glow">{roleIcon(career.role, 'h-7 w-7')}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Ваш ранг</p>
              <p className="text-2xl font-extrabold">{rank.title}</p>
              {rank.slogan && <p className="text-xs italic text-white/70">«{rank.slogan}»</p>}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-bg/50 px-3 py-2">
              <p className="text-[10.5px] font-semibold text-muted">Со своих продаж</p>
              <p className="font-num text-lg font-extrabold text-profit">{sharePercent('seller', DEFAULT_POOL)}%</p>
            </div>
            <div className="rounded-2xl bg-bg/50 px-3 py-2">
              <p className="text-[10.5px] font-semibold text-muted">С продаж команды</p>
              <p className={cn('font-num text-lg font-extrabold', netPct ? 'text-profit' : 'text-muted')}>{netPct ? `+${netPct}%` : 'с Лидера'}</p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted">Это базовые ставки. Точная зависит от оффера и указана в его карточке.</p>
          {next ? (
            <div className="mt-4">
              <p className="text-sm font-bold">До ранга {getRank(next.role).title}</p>
              <p className="mb-2 mt-0.5 text-xs text-muted">{progressLabel(next.role, next.value, next.target)}</p>
              <ProgressBar value={(next.value / next.target) * 100} />
              <p className="mt-2 text-[12px] leading-snug text-white/75">{rankRule(next.role)}.</p>
            </div>
          ) : (
            !career.plan || career.plan.mode === 'keep' ? <p className="mt-4 text-sm text-profit">Это высший ранг.</p> : null
          )}
        </section>

        {career.plan && <PlanCard plan={career.plan} />}

        <div className="grid grid-cols-3 gap-2">
          <KpiCard label="Мои за месяц" value={formatNumber(career.monthSales)} icon={<ShoppingBag className="h-4 w-4" />} className="p-3" />
          <KpiCard label="В команде" value={formatNumber(team.length)} icon={<Users className="h-4 w-4" />} accent="electric" className="p-3" />
          <KpiCard label="С команды" value={formatMoney(teamMonth)} icon={<Coins className="h-4 w-4" />} accent="profit" className="p-3 [&_p:nth-of-type(2)]:text-base" />
        </div>

        <section>
          <h2 className="mb-3 text-lg font-bold">Карьерная лестница</h2>
          <RankLadder key={career.role} role={career.role} />
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">Правила</h2>
          <Card>
            <ol className="space-y-2.5">
              {RANK_RULES.map((t, i) => (
                <li key={t} className="flex gap-3 text-[13px] leading-snug text-white/85">
                  <span className="font-num font-extrabold text-cyan">{i + 1}</span> {t}
                </li>
              ))}
            </ol>
          </Card>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">Правила ссылок</h2>
          <LinkRules />
        </section>

        <section className="pb-2">
          <h2 className="mb-3 text-lg font-bold">Моя команда</h2>
          <Card data-tour="team" className="mb-3">
            <InviteBlock user={user} career={career} />
          </Card>
          {(career.canInvite || team.length > 0) && <TeamList team={team} myRole={career.role} />}
        </section>
      </div>
    </div>
  );
};
