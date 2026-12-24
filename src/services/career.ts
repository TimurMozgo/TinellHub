import { CAREER_RULES } from '@/data/config';
import { nextRole, roleIndex } from '@/data/ranks';
import { hubYmd } from '@/lib/date';
import type { CareerStatus, PlanItem, Role } from '@/types';

/** Ранги считаются заново по журналу продаж, поэтому их нельзя «накрутить» или потерять */
export interface Person {
  id: string;
  mentorId?: string;
}

export interface Sale {
  id: string;
  sellerId: string;
  offerId: string;
  offerTitle: string;
  check: number;
  /** Комиссия оффера на момент продажи, % */
  poolPercent: number;
  /** Когда партнёр завершил заявку */
  createdAt: string;
  bookingNumber?: string;
}

export const monthOf = (d: string | Date): string => hubYmd(new Date(d)).slice(0, 7);

const nextMonth = (m: string): string => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};

type PlanRole = 'leader' | 'manager';
const isPlanRole = (r: Role): r is PlanRole => r === 'leader' || r === 'manager';
const planDone = (items: PlanItem[]): boolean => items.every((i) => i.value >= i.target);

export interface Replay {
  current: string;
  /** Ранг человека в этом месяце (понижение вступает в силу со следующего) */
  roleIn: (id: string, month: string) => Role;
  salesIn: (id: string, month: string) => number;
  /** Месяцев подряд без выполненного плана (по закрытым месяцам) */
  missed: (id: string) => number;
  /** Ранг получен в текущем месяце: план начинает действовать со следующего */
  promotedNow: (id: string) => boolean;
  /** Следующий ранг уже был и потерян: вернуть его можно только выполнив план */
  lost: (id: string) => boolean;
  plan: (id: string, role: PlanRole, month: string) => PlanItem[];
  children: (id: string) => string[];
  /** Пригласившие снизу вверх: сначала тот, кто пригласил, потом кто пригласил его */
  chain: (id: string) => string[];
}

export const replayCareer = (people: Person[], sales: Sale[], now = new Date()): Replay => {
  const { salesPerMonth, teamSize, graceMonths, keep } = CAREER_RULES;
  const current = monthOf(now);
  const counts = new Map<string, number>();
  const kids = new Map<string, string[]>();
  const mentor = new Map(people.map((p) => [p.id, p.mentorId]));
  const firstSale = new Map<string, string>();
  let first = current;
  for (const s of sales) {
    const m = monthOf(s.createdAt);
    if (m < first) first = m;
    if (m < (firstSale.get(s.sellerId) ?? '9999')) firstSale.set(s.sellerId, m);
    counts.set(`${s.sellerId}|${m}`, (counts.get(`${s.sellerId}|${m}`) ?? 0) + 1);
  }
  for (const p of people) if (p.mentorId) kids.set(p.mentorId, [...(kids.get(p.mentorId) ?? []), p.id]);

  const salesIn = (id: string, m: string) => counts.get(`${id}|${m}`) ?? 0;
  const children = (id: string) => kids.get(id) ?? [];
  const role = new Map<string, Role>(people.map((p) => [p.id, 'promoter' as Role]));
  const missed = new Map<string, number>();
  const promoted = new Map<string, string>();
  /** Высший ранг, который человек уже получал */
  const best = new Map<string, number>();
  const history = new Map<string, Map<string, Role>>();

  const activeKids = (id: string, m: string) => children(id).filter((c) => salesIn(c, m) >= salesPerMonth).length;
  const leaderKids = (id: string) => children(id).filter((c) => roleIndex(role.get(c)!) >= roleIndex('leader')).length;
  /** Новые люди в ветке на любой глубине, сделавшие первую продажу в этом месяце */
  const newcomers = (id: string, m: string): number => {
    const seen = new Set([id]);
    const walk = (p: string): number =>
      children(p).reduce((n, c) => {
        if (seen.has(c)) return n;
        seen.add(c);
        return n + (firstSale.get(c) === m ? 1 : 0) + walk(c);
      }, 0);
    return walk(id);
  };
  const plan = (id: string, r: PlanRole, m: string): PlanItem[] => [
    { id: 'ownSales', value: salesIn(id, m), target: keep[r].ownSales },
    { id: 'team', value: r === 'leader' ? activeKids(id, m) : leaderKids(id), target: keep[r].team },
    { id: 'newcomers', value: newcomers(id, m), target: keep[r].newcomers },
  ];
  const lost = (id: string, next: Role) => (best.get(id) ?? 0) >= roleIndex(next);
  const meets = (id: string, r: Role, m: string): boolean => {
    // потерянный ранг возвращается только за выполненный план, иначе он вернулся бы сам уже через месяц
    if (isPlanRole(r) && lost(id, r)) return planDone(plan(id, r, m));
    if (r === 'consultant') return salesIn(id, m) >= salesPerMonth;
    if (r === 'leader') return activeKids(id, m) >= teamSize;
    if (r === 'manager') return leaderKids(id) >= teamSize;
    return true;
  };

  for (let m = first; m <= current; m = nextMonth(m)) {
    // Повышения: повторяем, пока меняется, — новый Лидер может сразу поднять своего пригласившего до Менеджера
    for (let changed = true; changed; ) {
      changed = false;
      for (const { id } of people) {
        const next = nextRole(role.get(id)!);
        if (next && meets(id, next, m)) {
          role.set(id, next);
          best.set(id, Math.max(best.get(id) ?? 0, roleIndex(next)));
          promoted.set(id, m);
          missed.set(id, 0);
          changed = true;
        }
      }
    }
    history.set(m, new Map(role));
    if (m === current) break; // месяц ещё идёт, план не закрыт
    const down: [string, Role][] = [];
    for (const { id } of people) {
      const now = role.get(id)!;
      if (!isPlanRole(now) || promoted.get(id) === m) continue;
      const n = planDone(plan(id, now, m)) ? 0 : (missed.get(id) ?? 0) + 1;
      missed.set(id, n);
      if (n >= graceMonths) down.push([id, now === 'manager' ? 'leader' : 'consultant']);
    }
    for (const [id, to] of down) {
      role.set(id, to);
      missed.set(id, 0);
    }
  }

  return {
    current,
    roleIn: (id, m) => history.get(m)?.get(id) ?? 'promoter',
    salesIn,
    missed: (id) => missed.get(id) ?? 0,
    promotedNow: (id) => promoted.get(id) === current,
    lost: (id) => {
      const next = nextRole(role.get(id) ?? 'promoter');
      return !!next && lost(id, next);
    },
    plan,
    children,
    chain: (id) => {
      const out: string[] = [];
      for (let p = mentor.get(id); p && p !== id && !out.includes(p); p = mentor.get(p)) out.push(p);
      return out;
    },
  };
};

/** Кому положена доля с продажи этого человека: первый Лидер и первый Менеджер вверх по цепочке приглашений */
export const uplineOf = (r: Replay, sellerId: string, month: string): { leader?: string; manager?: string } => {
  const chain = r.chain(sellerId);
  return {
    leader: chain.find((id) => r.roleIn(id, month) === 'leader'),
    manager: chain.find((id) => r.roleIn(id, month) === 'manager'),
  };
};

/** Сделал ли человек месячную норму, с которой включается доход команды */
export const isActiveIn = (r: Replay, id: string, month: string): boolean => r.salesIn(id, month) >= CAREER_RULES.salesPerMonth;

export const careerStatus = (r: Replay, id: string): CareerStatus => {
  const role = r.roleIn(id, r.current);
  const { salesPerMonth, teamSize } = CAREER_RULES;
  const monthSales = r.salesIn(id, r.current);
  const activeDirect = r.children(id).filter((c) => isActiveIn(r, c, r.current)).length;
  const leadersDirect = r.children(id).filter((c) => roleIndex(r.roleIn(c, r.current)) >= roleIndex('leader')).length;
  const condition: Record<Role, { value: number; target: number }> = {
    promoter: { value: 1, target: 1 },
    consultant: { value: monthSales, target: salesPerMonth },
    leader: { value: activeDirect, target: teamSize },
    manager: { value: leadersDirect, target: teamSize },
  };
  const next = nextRole(role);
  const lost = r.lost(id);
  const planRole = lost && next && isPlanRole(next) ? next : isPlanRole(role) ? role : null;
  const items = planRole ? r.plan(id, planRole, r.current) : [];
  return {
    role,
    monthSales,
    activeDirect,
    leadersDirect,
    canInvite: roleIndex(role) >= roleIndex('consultant'),
    plan: planRole
      ? { mode: planRole === role ? 'keep' : 'return', role: planRole, items, done: planDone(items), missed: r.missed(id), justPromoted: r.promotedNow(id) }
      : null,
    next: next && !lost ? { role: next, ...condition[next] } : null,
  };
};
