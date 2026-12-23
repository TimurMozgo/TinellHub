import { Check, ChevronDown, Lock } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { keepRule, RANKS, rankRule, roleIndex } from '@/data/ranks';
import { cn } from '@/lib/cn';
import type { Role } from '@/types';
import { roleIcon } from '../ui/Badges';

/** Карьерная лестница: аккордеон из уровней data.js (условие, что даёт, советы) */
export const RankLadder = ({ role }: { role: Role }) => {
  const current = roleIndex(role);
  const [open, setOpen] = useState<Role | null>(RANKS[Math.min(current + 1, RANKS.length - 1)]?.id ?? null);

  // Уровни ниже раскрытого не прыгают, а доезжают до места: сразу ставим их куда нужно и двигаем через transform
  const list = useRef<HTMLDivElement>(null);
  const tops = useRef<number[] | null>(null);
  const measure = () => [...(list.current?.children ?? [])].map((el) => (el as HTMLElement).offsetTop);
  const toggle = (id: Role) => {
    tops.current = measure();
    setOpen(open === id ? null : id);
  };
  useLayoutEffect(() => {
    const from = tops.current;
    tops.current = null;
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = measure();
    [...(list.current?.children ?? [])].forEach((el, i) => {
      if (from[i] !== to[i]) el.animate([{ transform: `translateY(${from[i] - to[i]}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' });
    });
  }, [open]);

  return (
    <div className="relative">
      <div className="absolute bottom-6 left-[27px] top-6 w-0.5 bg-white/10" />
      <div
        className="absolute left-[27px] top-6 w-0.5 bg-gradient-to-b from-cyan to-electric"
        style={{ height: RANKS.length > 1 ? `calc(${(current / (RANKS.length - 1)) * 100}% - ${current === RANKS.length - 1 ? 48 : 24}px)` : 0 }}
      />
      <div ref={list} className="space-y-3">
        {RANKS.map((r, i) => {
          const done = i < current;
          const isCurrent = i === current;
          const expanded = open === r.id;
          return (
            <div key={r.id} className="relative flex gap-3">
              <div
                className={cn(
                  'z-10 mt-3 flex h-[38px] w-[38px] shrink-0 translate-x-2 items-center justify-center rounded-full border-2',
                  done && 'border-cyan bg-cyan text-bg',
                  isCurrent && 'border-cyan bg-bg text-cyan shadow-glow',
                  !done && !isCurrent && 'border-white/15 bg-bg text-muted',
                )}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i > current ? <Lock className="h-4 w-4" /> : roleIcon(r.id, 'h-4 w-4')}
              </div>
              <div className={cn('surface min-w-0 flex-1 rounded-3xl', isCurrent && 'border-cyan/40')}>
                <button onClick={() => toggle(r.id)} className="flex w-full items-center gap-2 p-4 text-left" aria-expanded={expanded}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold">
                      <span className="text-muted">{i + 1}.</span> {r.title}
                      {isCurrent && <span className="rounded-full bg-cyan/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-cyan">Вы здесь</span>}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {r.slogan && <span className="text-xs italic text-muted">«{r.slogan}»</span>}
                      <span className="rounded-full border border-profit/40 bg-profit/10 px-2 py-0.5 font-num text-[11px] font-extrabold text-profit">
                        {r.percentLabel}
                      </span>
                    </div>
                  </div>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', expanded && 'rotate-180')} />
                </button>
                {expanded && (
                  <div className="animate-fadeUp space-y-3 px-4 pb-4">
                    <div className="rounded-2xl border border-cyan/20 bg-cyan/[0.05] p-3">
                      <p className="text-[11px] font-bold text-cyan">Условие</p>
                      <p className="mt-1 text-sm font-semibold leading-snug">{rankRule(r.id)}</p>
                      {keepRule(r.id).length > 0 && (
                        <>
                          <p className="mt-3 text-[11px] font-bold text-cyan">План на месяц, чтобы удержать</p>
                          <ul className="mt-1 space-y-1">
                            {keepRule(r.id).map((t) => (
                              <li key={t} className="text-sm leading-snug">
                                {t}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                    {r.benefits.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Что даёт</p>
                        <ul className="space-y-1.5">
                          {r.benefits.map((t) => (
                            <li key={t} className="flex gap-2 text-sm leading-snug text-white/85">
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-profit" /> {t}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {r.tips.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Советы</p>
                        <ul className="space-y-1.5">
                          {r.tips.map((t) => (
                            <li key={t} className="flex gap-2 text-sm leading-snug text-white/85">
                              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-cyan" /> {t}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
