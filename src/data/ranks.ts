import type { CareerLevel, PlanItem, Role } from '@/types';
import { CAREER_LEVELS, CAREER_RULES } from './config';
import { plural } from '@/lib/format';

/** Ранги — из public/data.js (поле careerLevels), порядок в массиве = порядок роста */
export const RANKS: CareerLevel[] = CAREER_LEVELS;

export const ROLE_ORDER: Role[] = ['promoter', 'consultant', 'leader', 'manager'];

export const getRank = (role: Role): CareerLevel => RANKS.find((r) => r.id === role) ?? RANKS[0];

export const roleIndex = (role: Role): number => Math.max(0, ROLE_ORDER.indexOf(role));

export const nextRole = (role: Role): Role | undefined => ROLE_ORDER[roleIndex(role) + 1];

const { salesPerMonth: S, teamSize: T, graceMonths: G, keep } = CAREER_RULES;
const sales = (n: number) => `${n} ${plural(n, ['продажу', 'продажи', 'продаж'])}`;

/** Условие ранга словами — собирается из careerRules, чтобы текст не разошёлся с расчётом */
export const rankRule = (role: Role): string => {
  switch (role) {
    case 'promoter':
      return 'Войти в TinellHub';
    case 'consultant':
      return `Сделать ${sales(S)} за календарный месяц`;
    case 'leader':
      return `${T} лично приглашённых сделали минимум по ${S} ${plural(S, ['продаже', 'продажи', 'продаж'])} каждый за один месяц`;
    case 'manager':
      return `${T} лично приглашённых стали Лидерами и держат этот ранг`;
  }
};

/** Пункты месячного плана словами */
export const planText = (role: 'leader' | 'manager', id: PlanItem['id']): string => {
  if (id === 'ownSales') return 'Свои продажи';
  if (id === 'newcomers') return 'Новые люди в ветке с первой продажей';
  return role === 'leader' ? `Лично приглашённые, у кого от ${S} ${plural(S, ['продажи', 'продаж', 'продаж'])}` : 'Лично приглашённые в ранге Лидера';
};

export const keepRule = (role: Role): string[] =>
  role === 'leader' || role === 'manager' ? (['ownSales', 'team', 'newcomers'] as const).map((id) => `${planText(role, id)}: ${keep[role][id]}`) : [];

export const RANK_RULES: string[] = [
  'Считаются только продажи в статусе «Завершено», за календарный месяц.',
  'Ранг повышается автоматически, сразу после выполнения условия.',
  'Приглашать новичков можно с ранга Консультант. Приглашённый закрепляется за вами навсегда.',
  'Доход с команды начинается с ранга Лидер и идёт только вверх по прямой цепочке приглашений.',
  `Норма считается отдельно по каждому человеку: сделал ${sales(S)} за месяц — вам идёт доля со всех его продаж за этот месяц. Не сделал — за этот месяц ничего.`,
  'У Лидера и Менеджера есть месячный план: свои продажи, рабочая команда и новые люди. Нужно выполнить все три пункта. План действует со следующего месяца после повышения.',
  `Один месяц без плана — предупреждение. ${G} ${plural(G, ['месяц', 'месяца', 'месяцев'])} подряд — ранг понижается на один с 1-го числа.`,
  'Команда при понижении остаётся за вами. Чтобы вернуть ранг, выполните его план за один месяц: он вернётся сразу.',
  'Промоутер и Консультант не понижаются.',
];
