import { Users } from 'lucide-react';
import { CAREER_RULES } from '@/data/config';
import { roleIndex } from '@/data/ranks';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, plural } from '@/lib/format';
import type { Role, TeamMember } from '@/types';
import { Avatar } from '../ui/Avatar';
import { RankBadge } from '../ui/Badges';

const need = CAREER_RULES.salesPerMonth;

const incomeNote = (p: TeamMember, myRole: Role): { text: string; cls: string } => {
  const active = p.monthSales >= need;
  if (roleIndex(myRole) < roleIndex('leader')) return { text: active ? 'Норма выполнена' : `Ещё ${need - p.monthSales} до нормы`, cls: active ? 'text-profit' : 'text-muted' };
  if (!p.paysMe) return { text: p.paidTo ? `Процент получает ${p.paidTo}` : 'Процент не идёт', cls: 'text-muted' };
  return active ? { text: 'Доход включён', cls: 'text-profit' } : { text: `Доход включится с ${need}-й продажи`, cls: 'text-warn' };
};

/** Ветка: каждый человек со своим счётчиком месячной нормы */
export const TeamList = ({ team, myRole }: { team: TeamMember[]; myRole: Role }) => {
  if (!team.length) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-line px-6 py-8 text-center">
        <Users className="h-8 w-8 text-muted" />
        <p className="mt-3 text-sm font-semibold">В команде пока никого</p>
        <p className="mt-1 text-xs text-muted">Здесь появятся люди, которые войдут по вашей ссылке-приглашению</p>
      </div>
    );
  }
  return (
    <div className="overflow-hidden surface rounded-3xl">
      {team.map((p, i) => {
        const note = incomeNote(p, myRole);
        return (
          <div key={p.id} className={cn('flex items-start gap-3 px-4 py-3', i > 0 && 'border-t border-white/5')} style={{ paddingLeft: 16 + Math.min(p.level - 1, 3) * 18 }}>
            <Avatar name={p.name} photo={p.photoUrl} size={p.level === 1 ? 38 : 30} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-bold">{p.name}</p>
                {p.monthIncome > 0 && <p className="shrink-0 font-num text-sm font-extrabold text-profit">+{formatMoney(p.monthIncome)}</p>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <RankBadge role={p.role} />
                <span className="text-[11px] text-muted">{p.viaName ? `пригласил(а) ${p.viaName}` : `с ${formatDate(p.joinedAt)}`}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="flex gap-1" aria-hidden>
                  {Array.from({ length: need }, (_, k) => (
                    <span key={k} className={cn('h-1.5 w-5 rounded-full', k < p.monthSales ? 'bg-profit' : 'bg-white/10')} />
                  ))}
                </span>
                <span className="font-num text-[11px] font-bold">
                  {p.monthSales > need ? `${p.monthSales} ${plural(p.monthSales, ['продажа', 'продажи', 'продаж'])}` : `${p.monthSales} из ${need}`}
                </span>
              </div>
              <p className={cn('mt-1 text-[11px] font-semibold', note.cls)}>{note.text}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
