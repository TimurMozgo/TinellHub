import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { Tour } from '@/components/tour/Tour';
import { cn } from '@/lib/cn';
import { useAppStore } from '@/store/appStore';
import { useTourStore } from '@/store/tourStore';
import { BottomNav, sectionIndex, sectionOf } from './BottomNav';

export const AppLayout = () => {
  const location = useLocation();
  // плашки кабинета меняют адрес, но экран под ними остаётся тем же
  const screen = location.pathname.startsWith('/stats/') ? location.pathname : sectionOf(location.pathname);
  // новый экран въезжает с той стороны, где его вкладка
  const index = sectionIndex(location.pathname);
  const last = useRef({ screen, index, from: '0px' });
  if (last.current.screen !== screen) last.current = { screen, index, from: index === last.current.index ? '0px' : index > last.current.index ? '28px' : '-28px' };
  const loadData = useAppStore((s) => s.loadData);
  const loadOffers = useAppStore((s) => s.loadOffers);
  const sync = useAppStore((s) => s.sync);
  const pull = useAppStore((s) => s.pull);

  useEffect(() => {
    loadOffers();
    loadData();
    // Фоновая синхронизация трекера раз в минуту, пока приложение открыто
    const id = setInterval(() => sync(false), 60_000);
    // Ранг, баланс и выплаты зависят от заявок, команды и админа — подхватываем их изменения
    const live = setInterval(pull, 5_000);
    return () => {
      clearInterval(id);
      clearInterval(live);
    };
  }, [loadData, loadOffers, sync, pull]);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  // Обучение запускается само при первом входе, на любом экране
  const needsTour = useAppStore((s) => !!s.data && !s.data.tourDone);
  const { active: touring, start, stop } = useTourStore();
  useEffect(() => {
    if (needsTour) start();
  }, [needsTour, start]);
  useEffect(() => stop, [stop]);

  return (
    // во время обучения внизу больше места, чтобы любой раздел поднимался выше текста
    <div className={cn('mx-auto min-h-screen max-w-[430px] overflow-x-clip', touring ? 'pb-[440px]' : 'pb-[calc(108px+env(safe-area-inset-bottom))]')}>
      <Logo className="px-4 pt-[max(14px,env(safe-area-inset-top))]" />
      <main key={screen} className="animate-screenIn px-4 pt-3" style={{ '--from': last.current.from } as CSSProperties}>
        <Outlet />
      </main>
      <BottomNav />
      <Tour />
    </div>
  );
};
