import { LayoutGrid, TrendingUp, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/appStore';

const items = [
  { to: '/offers', label: 'Офферы', icon: LayoutGrid },
  { to: '/career', label: 'Карьера', icon: TrendingUp },
  { to: '/profile', label: 'Профиль', icon: UserRound },
];

/** Раздел меню для адреса: «Сохранённые» живут в офферах, плашки и статистика — в профиле */
export const sectionOf = (path: string): string => (path === '/offers' || path === '/folder' ? '/offers' : path === '/career' ? '/career' : '/profile');

export const BottomNav = () => {
  const alerts = useAppStore((s) => s.data?.alerts.length ?? 0);
  const active = sectionOf(useLocation().pathname);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-[430px] border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <ul className="grid grid-cols-3">
        {items.map(({ to, label, icon: Icon }) => {
          const isActive = to === active;
          return (
            <li key={to}>
              <Link
                to={to}
                data-tour={`nav:${to}`}
                onClick={() => haptic('light')}
                aria-current={isActive ? 'page' : undefined}
                className={cn('relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-semibold transition-colors', isActive ? 'text-cyan' : 'text-muted hover:text-white')}
              >
                <span
                  className={cn('absolute top-0 h-0.5 w-8 rounded-full bg-cyan shadow-glow transition-all duration-300', isActive ? 'opacity-100' : 'scale-x-0 opacity-0')}
                />
                <span className="relative">
                  <Icon className={cn('h-[22px] w-[22px] transition-transform duration-200', isActive && 'scale-110')} strokeWidth={isActive ? 2.4 : 2} />
                  {to === '/profile' && alerts > 0 && (
                    <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-bg" role="img" aria-label="Есть новое в заявках" />
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
