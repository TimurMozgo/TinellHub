import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { Tour } from '@/components/tour/Tour';
import { cn } from '@/lib/cn';
import { useAppStore } from '@/store/appStore';
import { useTourStore } from '@/store/tourStore';
import { BottomNav, sectionOf } from './BottomNav';

export const AppLayout = () => {
  const location = useLocation();
  // плашки профиля и вкладки офферов меняют адрес, но экран под ними остаётся тем же
  const screen = location.pathname.startsWith('/stats/') ? location.pathname : sectionOf(location.pathname);
  const { loadData, loadOffers, sync, pull } = useAppStore();

  useEffect(() => {
    loadOffers();
    loadData();
    // Фоновая синхронизация трекера раз в минуту, пока приложение открыто
    const id = setInterval(() => sync(false), 60_000);
    // Ранг, баланс и выплаты зависят от партнёра, команды и админа — подхватываем их изменения
    const live = setInterval(pull, 5_000);
    return () => {
      clearInterval(id);
      clearInterval(live);
    };
  }, [loadData, loadOffers, sync, pull]);

  useEffect(() => {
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
    <div className={cn('mx-auto min-h-screen max-w-[430px]', touring ? 'pb-[420px]' : 'pb-[calc(84px+env(safe-area-inset-bottom))]')}>
      <Logo className="px-4 pt-[max(14px,env(safe-area-inset-top))]" />
      <main key={screen} className="animate-fadeUp px-4 pt-3">
        <Outlet />
      </main>
      <BottomNav />
      <Tour />
    </div>
  );
};
