export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: TelegramUser; start_param?: string };
  colorScheme: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  };
  openTelegramLink?: (url: string) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export const getWebApp = (): TelegramWebApp | undefined => {
  const wa = window.Telegram?.WebApp;
  return wa && wa.initData ? wa : undefined;
};

const launchedFromTelegram = (): boolean => {
  if (window.location.hash.startsWith('#tgWebApp')) return true;
  try {
    // Сюда telegram-web-app.js сохраняет параметры запуска, они нужны после перезагрузки страницы
    return !!JSON.parse(sessionStorage.getItem('__telegram__initParams') ?? '{}').tgWebAppData;
  } catch {
    return false;
  }
};

/**
 * Telegram передаёт параметры запуска в хэше адреса (#tgWebAppData=…), а HashRouter принимает их за адрес страницы.
 * Ждём, пока telegram-web-app.js их прочитает, и убираем из адреса. Вне Telegram ничего не ждём.
 */
export const prepareTelegramLaunch = async (timeoutMs = 5000): Promise<void> => {
  if (!launchedFromTelegram()) return;
  const deadline = Date.now() + timeoutMs;
  while (!window.Telegram?.WebApp && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  if (window.location.hash.startsWith('#tgWebApp')) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  }
};

export const initTelegram = (): void => {
  const wa = getWebApp();
  if (!wa) return;
  wa.ready();
  wa.expand();
  wa.setHeaderColor?.('#0A0D14');
  wa.setBackgroundColor?.('#0A0D14');
};

let hapticsEnabled = true;
export const setHapticsEnabled = (v: boolean): void => {
  hapticsEnabled = v;
};

export const haptic = (kind: 'light' | 'success' | 'error' = 'light'): void => {
  if (!hapticsEnabled) return;
  const hf = getWebApp()?.HapticFeedback;
  if (hf) {
    if (kind === 'light') hf.impactOccurred('light');
    else hf.notificationOccurred(kind);
    return;
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(kind === 'light' ? 8 : 18);
};

/** Открыть диалог «Поделиться» в Telegram, либо системный share, либо вернуть false */
export const shareLink = async (url: string, text: string): Promise<boolean> => {
  const wa = getWebApp();
  const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  if (wa?.openTelegramLink) {
    wa.openTelegramLink(tgUrl);
    return true;
  }
  if (navigator.share) {
    try {
      await navigator.share({ url, text });
      return true;
    } catch {
      return false;
    }
  }
  return false;
};

export const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* переходим к fallback */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  return ok;
};
