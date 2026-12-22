import { create } from 'zustand';
import { getWebApp } from '@/lib/telegram';
import { api } from '@/services/api';
import type { AccountKind, User } from '@/types';

type Status = 'idle' | 'checking' | 'authenticated' | 'guest';

const INVITE_KEY = 'tinel-hub-invite';

/** Идентификатор пригласившего из ссылки-приглашения (startapp=ref_…) — запоминаем до входа */
export const saveInvite = (ref: string) => {
  try {
    localStorage.setItem(INVITE_KEY, ref);
  } catch {
    /* не критично */
  }
};
export const pendingInvite = (): string | null => {
  try {
    return localStorage.getItem(INVITE_KEY);
  } catch {
    return null;
  }
};

interface AuthState {
  user: User | null;
  status: Status;
  bootstrap: () => Promise<void>;
  /** Вход через Telegram под своей ролью. Вне Telegram (демо) — готовым тестовым профилем */
  login: (kind: AccountKind, demoUserId: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: 'idle',
  bootstrap: async () => {
    set({ status: 'checking' });
    const user = await api.auth.me();
    set({ user, status: user ? 'authenticated' : 'guest' });
  },
  login: async (kind, demoUserId) => {
    const wa = getWebApp();
    const tgUser = wa?.initDataUnsafe.user;
    const tg = wa && tgUser ? { initData: wa.initData, user: tgUser, inviteRef: pendingInvite() ?? undefined } : null;
    const user = !tg ? await api.auth.loginDemo(demoUserId, kind) : kind === 'promoter' ? await api.auth.loginPromoter(tg) : await api.auth.loginStaff(kind, tg);
    try {
      localStorage.removeItem(INVITE_KEY);
    } catch {
      /* не критично */
    }
    set({ user, status: 'authenticated' });
  },
  logout: async () => {
    await api.auth.logout();
    set({ user: null, status: 'guest' });
  },
  setUser: (user) => set({ user }),
}));
