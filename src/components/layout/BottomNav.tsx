import { Bookmark, LayoutGrid, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

/** Порядок экранов слева направо, кабинет последний */
export const sectionIndex = (path: string): number => {
  const i = items.findIndex((x) => x.to === path);
  return i < 0 ? items.length : i;
};

const glass = 'glass border border-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.14),inset_0_-1px_0_rgba(0,0,0,0.4)]';
const fade = 'transition-opacity duration-300';

/**
 * Плавающее меню: панель с вкладками и отдельный круг с аватаром, он открывает личный кабинет.
 * Капсула трогается сразу по нажатию, не дожидаясь, пока соберётся новый экран.
 */
export const BottomNav = () => {
  const hasAlerts = useAppStore((s) => !!s.data?.alerts.length);
  const name = useAuthStore((s) => s.user?.name ?? '');
  const photo = useAuthStore((s) => s.user?.photoUrl);
  const { pathname } = useLocation();
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [pathname]);
  const active = tapped ?? sectionOf(pathname);
  const index = items.findIndex((i) => i.to === active);
  const inProfile = index < 0;
  // из кабинета капсула проявляется там, где погасла, и оттуда едет к вкладке
  const place = useRef(0);
  if (!inProfile) place.current = index;

  const tap = (to: string) => {
    haptic('light');
    setTapped(to);
  };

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
            className={cn(
              'absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full border border-white/15 will-change-transform',
              'bg-[radial-gradient(ellipse_80%_70%_at_50%_100%,rgba(59,157,255,0.38),transparent),linear-gradient(180deg,rgba(255,255,255,0.2),rgba(255,255,255,0.06))]',
              'shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_8px_rgba(0,0,0,0.4)]',
              'transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(.3,1.25,.4,1)]',
              inProfile && 'opacity-0',
            )}
            style={{ transform: `translate3d(${place.current * 100}%, 0, 0)` }}
          />
          {items.map(({ to, label, icon: Icon }) => {
            const isActive = to === active;
            const fill = to === '/career' ? 'none' : 'currentColor';
            return (
              <li key={to} className="relative min-w-0">
                <Link
                  to={to}
                  data-tour={`nav:${to}`}
                  onClick={() => tap(to)}
                  aria-current={isActive ? 'page' : undefined}
                  className="press relative block h-full rounded-full text-[11px] font-semibold leading-none max-[359px]:text-[10px] max-[359px]:tracking-tight"
                >
                  {/* серый и синий вид лежат друг на друге: меняется только прозрачность */}
                  <span className={cn('absolute inset-0 flex flex-col items-center justify-center gap-1 text-white/65', fade, isActive && 'opacity-0')}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={2.2} />
                    {label}
                  </span>
                  <span aria-hidden="true" className={cn('absolute inset-0 flex flex-col items-center justify-center gap-1 text-[#4DA6FF]', fade, !isActive && 'opacity-0')}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={2.2} fill={fill} />
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link
          to="/profile"
          data-tour="nav:/profile"
          onClick={() => tap('/profile')}
          aria-label="Личный кабинет"
          aria-current={inProfile ? 'page' : undefined}
          className={cn('press relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full', glass)}
        >
          <span className={cn('absolute inset-[3px] rounded-full border-2 border-[#4DA6FF]', fade, !inProfile && 'opacity-0')} />
          <Avatar name={name} photo={photo} size={48} />
          {hasAlerts && <span className="absolute right-1 top-1 h-3 w-3 rounded-full bg-danger ring-2 ring-bg" role="img" aria-label="Есть новое в заявках" />}
        </Link>
      </nav>
    </>
  );
};
