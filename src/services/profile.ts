import type { TelegramUser } from '@/lib/telegram';
import type { User } from '@/types';

/** Имя, ник и фото всегда берутся из Telegram, в самом хабе их поменять нельзя */
export const profileFrom = (t: TelegramUser): Pick<User, 'name' | 'telegramUsername' | 'photoUrl'> => ({
  name: [t.first_name, t.last_name].map((x) => x?.trim()).filter(Boolean).join(' ') || t.username || 'Без имени',
  telegramUsername: t.username,
  photoUrl: t.photo_url?.startsWith('https://') ? t.photo_url : undefined,
});
