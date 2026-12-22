import { create } from 'zustand';
import { getOffer } from '@/data/offers';
import { getRank, roleIndex } from '@/data/ranks';
import { plural } from '@/lib/format';
import { haptic, setHapticsEnabled } from '@/lib/telegram';
import { api } from '@/services/api';
import { makeSavedOffer } from '@/services/seed';
import type { Offer, User, AppData, UserSettings } from '@/types';
import { useAuthStore } from './authStore';
import { toast } from './toastStore';

interface AppState {
  offers: Offer[];
  offersLoading: boolean;
  data: AppData | null;
  dataLoading: boolean;
  syncing: boolean;
  loadOffers: () => Promise<void>;
  loadData: () => Promise<void>;
  /** Перечитать данные без трекера: партнёр или админ мог что-то изменить */
  pull: () => Promise<void>;
  sync: (manual?: boolean) => Promise<void>;
  isSaved: (offerId: string) => boolean;
  toggleSave: (offerId: string) => Promise<void>;
  removeSaved: (offerId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  /** Заявки просмотрены: гасит точку на «Профиле» */
  markAlertsSeen: () => Promise<void>;
  markTourDone: () => Promise<void>;
  resetData: () => Promise<void>;
  clear: () => void;
}

const applyUser = (prev: User | null, next: User) => {
  useAuthStore.getState().setUser(next);
  if (prev && roleIndex(next.role) > roleIndex(prev.role)) {
    haptic('success');
    toast.success(`Новый ранг: ${getRank(next.role).title}!`, 'Что изменилось, смотрите в разделе «Карьера»');
  }
};

export const useAppStore = create<AppState>((set, get) => ({
  offers: [],
  offersLoading: false,
  data: null,
  dataLoading: false,
  syncing: false,

  loadOffers: async () => {
    // новые офферы админа должны появиться без перезагрузки, скелетон нужен только в первый раз
    if (!get().offers.length) set({ offersLoading: true });
    const offers = await api.offers.list();
    set({ offers, offersLoading: false });
  },

  loadData: async () => {
    set({ dataLoading: true });
    try {
      const { user, data } = await api.me.load();
      setHapticsEnabled(data.settings.haptics);
      applyUser(useAuthStore.getState().user, user);
      set({ data, dataLoading: false });
      await get().sync(false);
    } catch (e) {
      set({ dataLoading: false });
      toast.error('Не удалось загрузить данные', (e as Error).message);
    }
  },

  pull: async () => {
    if (get().syncing || !get().data) return;
    try {
      const { user, data } = await api.me.load();
      // без изменений не перерисовываем экран, иначе график каждый раз строился бы заново
      if (JSON.stringify(data) === JSON.stringify(get().data)) return;
      applyUser(useAuthStore.getState().user, user);
      set({ data });
    } catch {
      /* сессия закончилась — это покажет следующий запрос */
    }
  },

  sync: async (manual = false) => {
    if (get().syncing) return;
    set({ syncing: true });
    try {
      const prevUser = useAuthStore.getState().user;
      const { user, ...result } = await api.me.sync(manual ? 2 : 0);
      applyUser(prevUser, user);
      set({ data: result.data });
      const nb = result.newBookings;
      if (nb.length > 0) {
        if (result.data.settings.notifications) {
          toast.success(
            nb.length === 1 ? `Новая заявка ${nb[0].number}` : `${nb.length} ${plural(nb.length, ['новая заявка', 'новые заявки', 'новых заявок'])}`,
            nb.length === 1 ? `${nb[0].offerTitle} · ждёт подтверждения предоплаты` : 'Комиссия подтвердится, когда клиент приедет и доплатит',
          );
        }
      } else if (manual) {
        toast.info(
          'Данные обновлены',
          result.newClicks > 0 ? `+${result.newClicks} ${plural(result.newClicks, ['переход', 'перехода', 'переходов'])}, новых заявок пока нет` : 'Новых событий нет',
        );
      }
    } catch (e) {
      if (manual) toast.error('Ошибка синхронизации', (e as Error).message);
    } finally {
      set({ syncing: false });
    }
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
    set({ data: { ...data, savedOffers: [makeSavedOffer(user, offerId), ...data.savedOffers] } });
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
          const restored = await api.folder.restore(removed);
          set({ data: restored });
          toast.success('Оффер снова в сохранённых');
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
    const next = await api.me.updateSettings(patch);
    if (patch.haptics !== undefined) setHapticsEnabled(patch.haptics);
    set({ data: next });
  },

  markAlertsSeen: async () => {
    set({ data: await api.me.markAlertsSeen() });
  },

  markTourDone: async () => {
    set({ data: await api.me.markTourDone() });
  },

  resetData: async () => {
    await api.me.resetDemo();
    const { user, data } = await api.me.load();
    useAuthStore.getState().setUser(user);
    set({ data });
    toast.success('Демо-данные восстановлены');
  },

  clear: () => set({ data: null }),
}));
