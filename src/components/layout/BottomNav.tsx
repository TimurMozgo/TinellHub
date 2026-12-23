import { Bookmark, LayoutGrid, TrendingUp } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';

const items = [
  { to: '/offers', label: 'Офферы', icon: LayoutGrid },
  { to: '/folder', label: 'Сохранённые', icon: Bookmark },
  { to: '/career', label: 'Карьера', icon: TrendingUp },
];

/** Раздел меню для адреса: всё, чего нет во вкладках, живёт в личном кабинете */
export const sectionOf = (path: string): string => items.find((i) => i.to === path)?.to ?? '/profile';

/** Матовое стекло: общее для панели вкладок и круга с аватаром */
const glass = 'border border-white/10 bg-[#20242E]/65 shadow-[0_8px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl backdrop-saturate-150';

/** Плавающее меню: панель с вкладками и отдельный круг с аватаром, он открывает личный кабинет */
export const BottomNav = () => {
  const alerts = useAppStore((s) => s.data?.alerts.length ?? 0);
  const name = useAuthStore((s) => s.user?.name ?? '');
  const active = sectionOf(useLocation().pathname);
  const index = items.findIndex((i) => i.to === active);
  const inProfile = active === '/profile';
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-28 bg-gradient-to-t from-bg via-bg/60 to-transparent" />
      <nav
        aria-label="Главное меню"
        className="pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-[430px] items-center gap-2 px-3 [&>*]:pointer-events-auto"
      >
        <ul className={cn('relative grid h-16 min-w-0 flex-1 grid-cols-3 rounded-full p-1', glass)}>
          <li
            aria-hidden="true"
            className={cn('absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full border border-white/10 bg-white/10 transition-all duration-300 ease-out', index < 0 && 'opacity-0')}
            style={{ transform: `translateX(${Math.max(0, index) * 100}%)` }}
          />
          {items.map(({ to, label, icon: Icon }) => {
            const isActive = to === active;
            return (
              <li key={to} className="relative min-w-0">
                <Link
                  to={to}
                  data-tour={`nav:${to}`}
                  onClick={() => haptic('light')}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-full flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold leading-none transition-colors max-[359px]:text-[10px]',
                    isActive ? 'text-[#3B9DFF]' : 'text-white/60 hover:text-white',
                  )}
                >
                  <Icon className="h-[22px] w-[22px]" strokeWidth={2.2} fill={isActive && to !== '/career' ? 'currentColor' : 'none'} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link
          to="/profile"
          data-tour="nav:/profile"
          onClick={() => haptic('light')}
          aria-label="Личный кабинет"
          aria-current={inProfile ? 'page' : undefined}
          className={cn('relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95', glass)}
        >
          <Avatar name={name} size={50} className={cn('transition-shadow', inProfile && 'ring-2 ring-[#3B9DFF] ring-offset-2 ring-offset-[#20242E]')} />
          {alerts > 0 && <span className="absolute right-1 top-1 h-3 w-3 rounded-full bg-danger ring-2 ring-bg" role="img" aria-label="Есть новое в заявках" />}
        </Link>
      </nav>
    </>
  );
};
