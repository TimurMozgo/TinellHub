import { create } from 'zustand';
import { getOffer } from '@/data/offers';
import { getRank, roleIndex } from '@/data/ranks';
import { plural } from '@/lib/format';
import { haptic, setHapticsEnabled } from '@/lib/telegram';
import { api } from '@/services/api';
import { makeSavedOffer } from '@/services/userData';
import type { Offer, User, AppData, UserSettings } from '@/types';
import { useAuthStore } from './authStore';
import { toast } from './toastStore';

interface AppState {
  offers: Offer[];
  offersLoading: boolean;
  data: AppData | null;
  dataLoading: boolean;
  refreshing: boolean;
  loadOffers: () => Promise<void>;
  loadData: () => Promise<void>;
  /** Перечитать данные: админ мог что-то изменить */
  pull: () => Promise<void>;
  /** То же по кнопке, с индикатором */
  refresh: () => Promise<void>;
  isSaved: (offerId: string) => boolean;
  toggleSave: (offerId: string) => Promise<void>;
  removeSaved: (offerId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  /** Заявки просмотрены: гасит точку на аватаре */
  markAlertsSeen: () => Promise<void>;
  markTourDone: () => Promise<void>;
  clear: () => void;
}

const applyUser = (prev: User | null, next: User) => {
  useAuthStore.getState().setUser(next);
  if (prev && roleIndex(next.role) > roleIndex(prev.role)) {
    haptic('success');
    toast.success(`Новый ранг: ${getRank(next.role).title}!`, 'Что изменилось, смотрите в разделе «Карьера»');
  }
};

const notifyNewBookings = (prev: AppData, next: AppData) => {
  const fresh = next.alerts.filter((a) => a.startsWith('new:') && !prev.alerts.includes(a)).length;
  if (!fresh || !next.settings.notifications) return;
  toast.success(`${fresh} ${plural(fresh, ['новая заявка', 'новые заявки', 'новых заявок'])}`, 'Комиссия подтвердится, когда клиент приедет и доплатит');
};

export const useAppStore = create<AppState>((set, get) => ({
  offers: [],
  offersLoading: true,
  data: null,
  dataLoading: false,
  refreshing: false,

  loadOffers: async () => {
    try {
      set({ offers: await api.offers.list(), offersLoading: false });
    } catch (e) {
      set({ offersLoading: false });
      toast.error('Не удалось загрузить офферы', (e as Error).message);
    }
  },

  loadData: async () => {
    set({ dataLoading: true });
    try {
      const { user, data } = await api.me.load();
      setHapticsEnabled(data.settings.haptics);
      applyUser(useAuthStore.getState().user, user);
      set({ data, dataLoading: false });
    } catch (e) {
      set({ dataLoading: false });
      toast.error('Не удалось загрузить данные', (e as Error).message);
    }
  },

  pull: async () => {
    const prev = get().data;
    if (!prev) return;
    try {
      const { user, data } = await api.me.load();
      // без изменений не перерисовываем экран, иначе график каждый раз строился бы заново
      if (JSON.stringify(data) === JSON.stringify(prev)) return;
      applyUser(useAuthStore.getState().user, user);
      set({ data });
      notifyNewBookings(prev, data);
    } catch {
      /* сессия закончилась — это покажет следующий запрос */
    }
  },

  refresh: async () => {
    if (get().refreshing) return;
    set({ refreshing: true });
    await get().pull();
    set({ refreshing: false });
  },

  isSaved: (offerId) => !!get().data?.savedOffers.some((s) => s.offerId === offerId),

  toggleSave: async (offerId) => {
    const { data } = get();
    const user = useAuthStore.getState().user;
    if (!data || !user) return;
    const offer = getOffer(offerId);
    if (!offer) return;
    const wasSaved = get().isSaved(offerId);
    if (wasSaved) {
      await get().removeSaved(offerId);
      return;
    }
    // Оптимистичное обновление: UI меняется мгновенно
    set({ data: { ...data, savedOffers: [{ ...makeSavedOffer(offerId), link: null }, ...data.savedOffers] } });
    haptic('success');
    try {
      const next = await api.folder.save(offerId);
      set({ data: next });
      toast.success('Сохранено', offer.title);
    } catch (e) {
      set({ data });
      toast.error('Не удалось сохранить', (e as Error).message);
    }
  },

  removeSaved: async (offerId) => {
    const { data } = get();
    if (!data) return;
    const removed = data.savedOffers.find((s) => s.offerId === offerId);
    if (!removed) return;
    set({ data: { ...data, savedOffers: data.savedOffers.filter((s) => s.offerId !== offerId) } });
    haptic('light');
    try {
      const next = await api.folder.remove(offerId);
      set({ data: next });
      toast.success('Убрано из сохранённых', getOffer(offerId)?.title, {
        label: 'Вернуть',
        onClick: async () => {
          try {
            const restored = await api.folder.restore(removed);
            set({ data: restored });
            toast.success('Оффер снова в сохранённых');
          } catch (e) {
            toast.error('Не удалось вернуть', (e as Error).message);
          }
        },
      });
    } catch (e) {
      set({ data });
      toast.error('Не удалось удалить', (e as Error).message);
    }
  },

  updateSettings: async (patch) => {
    const { data } = get();
    if (!data) return;
    try {
      const next = await api.me.updateSettings(patch);
      if (patch.haptics !== undefined) setHapticsEnabled(patch.haptics);
      set({ data: next });
    } catch (e) {
      toast.error('Не удалось сохранить', (e as Error).message);
    }
  },

  markAlertsSeen: async () => {
    await api.me.markAlertsSeen().then((data) => set({ data })).catch(() => undefined);
  },

  markTourDone: async () => {
    await api.me.markTourDone().then((data) => set({ data })).catch(() => undefined);
  },

  clear: () => set({ data: null }),
}));
