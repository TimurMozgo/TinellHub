import { SERVER_URL } from '@/data/config';

/** С сервером опрашиваем реже: каждый запрос тратит бесплатный лимит Supabase */
const SERVER_POLL_MS = 30_000;

/** Повторяет запрос, пока хаб на экране, и сразу обновляет данные при возвращении в него */
export const startPolling = (run: () => void, localMs: number): (() => void) => {
  const tick = () => {
    if (!document.hidden) run();
  };
  const id = setInterval(tick, SERVER_URL ? SERVER_POLL_MS : localMs);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', tick);
  };
};
