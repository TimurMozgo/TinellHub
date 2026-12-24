import { useCallback, useEffect, useState } from 'react';
import { invalidateDb } from '@/services/db';
import { startPolling } from './polling';

/**
 * Загружает данные и перечитывает их раз в несколько секунд,
 * чтобы статус заявки обновлялся сразу у промоутера и админа (даже в разных вкладках).
 */
export const usePolled = <T,>(load: () => Promise<T>, deps: unknown[], intervalMs = 3000) => {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  const refresh = useCallback(async () => {
    try {
      const v = await run();
      setValue(v);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [run]);

  useEffect(() => {
    setValue(null);
    refresh();
    return startPolling(() => {
      invalidateDb();
      refresh();
    }, intervalMs);
  }, [refresh, intervalMs]);

  return { value, error, refresh };
};
