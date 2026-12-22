import { create } from 'zustand';
import { useAppStore } from './appStore';

interface TourState {
  active: boolean;
  step: number;
  start: () => void;
  go: (step: number) => void;
  /** Выход из аккаунта во время обучения: в следующий раз начнётся заново */
  stop: () => void;
  /** Дошли до конца или закрыли: сам по себе показ больше не запускается */
  finish: () => void;
}

export const useTourStore = create<TourState>((set) => ({
  active: false,
  step: 0,
  start: () => set({ active: true, step: 0 }),
  go: (step) => set({ step }),
  stop: () => set({ active: false }),
  finish: () => {
    set({ active: false });
    void useAppStore.getState().markTourDone();
  },
}));
