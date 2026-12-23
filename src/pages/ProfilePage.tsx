import { BarChart3, Check, ClipboardList, Link2, Pencil, Settings, Wallet, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { BookingsPanel } from '@/components/profile/BookingsPanel';
import { LinksPanel } from '@/components/profile/LinksPanel';
import { SettingsPanel } from '@/components/profile/SettingsPanel';
import { StatsPanel } from '@/components/profile/StatsPanel';
import { WalletPanel } from '@/components/profile/WalletPanel';
import { Avatar } from '@/components/ui/Avatar';
import { RankBadge } from '@/components/ui/Badges';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import { validateName } from '@/lib/validation';
import { api } from '@/services/api';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import type { AppData } from '@/types';

interface Section {
  path: string;
  title: string;
  icon: LucideIcon;
  tone: string;
  hint: (d: AppData) => string;
  Panel: ComponentType;
}

/** Разделы кабинета: плитка открывает плашку снизу, у каждой свой адрес */
const SECTIONS: Section[] = [
  {
    path: '/links',
    title: 'Мои ссылки',
    icon: Link2,
    tone: 'bg-[#A78BFA]/15 text-[#C4B5FD]',
    hint: (d) => {
      const off = d.savedOffers.filter((s) => s.tag && s.tag.status !== 'active').length;
      return off ? `Отключено меток: ${off}` : 'Личные метки и правила';
    },
    Panel: LinksPanel,
  },
  {
    path: '/bookings',
    title: 'Заявки',
    icon: ClipboardList,
    tone: 'bg-cyan/15 text-cyan',
    hint: (d) => (d.alerts.length ? `Новое: ${d.alerts.length}` : 'Клиенты и статусы'),
    Panel: BookingsPanel,
  },
  { path: '/stats', title: 'Статистика', icon: BarChart3, tone: 'bg-electric/20 text-[#7FB0FF]', hint: () => 'Доход и офферы', Panel: StatsPanel },
  { path: '/wallet', title: 'Кошелёк', icon: Wallet, tone: 'bg-profit/15 text-profit', hint: (d) => formatMoney(d.balance.available), Panel: WalletPanel },
  { path: '/settings', title: 'Настройки', icon: Settings, tone: 'bg-white/10 text-white/80', hint: () => 'Уведомления, выход', Panel: SettingsPanel },
];

export const ProfilePage = () => {
  const user = useAuthStore((s) => s.user);
  const data = useAppStore((s) => s.data);
  const navigate = useNavigate();
  const location = useLocation();
  const current = SECTIONS.find((s) => s.path === location.pathname);
  // содержимое остаётся на месте, пока плашка уезжает вниз
  const [shown, setShown] = useState(current);
  useEffect(() => {
    if (current) setShown(current);
  }, [current]);
  const section = current ?? shown;

  const close = () => {
    if (!current) return;
    if ((location.state as { sheet?: boolean } | null)?.sheet) navigate(-1);
    else navigate('/profile', { replace: true });
  };

  if (!user) return null;

  return (
    <div>
      <PageHeader title="Личный кабинет" />
      <UserCard />

      <nav className="mt-4 grid grid-cols-2 gap-3" aria-label="Разделы кабинета">
        {SECTIONS.map(({ path, title, icon: Icon, tone, hint }) => {
          const fresh = path === '/bookings' && !!data?.alerts.length;
          return (
            <button
              key={path}
              data-tour={path}
              onClick={() => {
                haptic('light');
                navigate(path, { state: { sheet: true } });
              }}
              className="relative min-w-0 rounded-3xl border border-line bg-card p-4 text-left first:col-span-2 transition-all duration-200 hover:border-cyan/40 active:scale-[0.97]"
            >
              <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', tone)}>
                <Icon className="h-6 w-6" />
              </span>
              <span className="mt-3 block text-[15px] font-bold">{title}</span>
              <span className={cn('mt-0.5 block truncate text-xs', fresh ? 'font-bold text-danger' : 'text-muted')}>{data ? hint(data) : '…'}</span>
              {fresh && <span className="absolute right-4 top-4 h-2.5 w-2.5 rounded-full bg-danger" />}
            </button>
          );
        })}
      </nav>
      <p className="mt-5 pb-2 text-center text-xs text-muted">TinellHub · версия 1.3.0</p>

      <BottomSheet open={!!current} onClose={close} title={section?.title}>
        {section && <section.Panel key={section.path} />}
      </BottomSheet>
    </div>
  );
};

const UserCard = () => {
  const { user, setUser } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const saveName = async () => {
    const err = validateName(name);
    setNameError(err);
    if (err) return;
    setSaving(true);
    const updated = await api.me.updateProfile({ name });
    setUser(updated);
    setSaving(false);
    setEditing(false);
    toast.success('Имя обновлено');
  };

  return (
    <Card data-tour="user">
      <div className="flex items-center gap-4">
        <Avatar name={user.name} size={64} className="shrink-0 shadow-glow" />
        <div className="min-w-0 flex-1">
          {editing ? (
            <>
              <div className="flex items-center gap-2">
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameError(null);
                  }}
                  autoFocus
                  className="h-10 w-full min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-base font-bold outline-none focus:border-cyan/60"
                  aria-label="Имя"
                />
                <button onClick={saveName} disabled={saving} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-profit/15 text-profit" aria-label="Сохранить">
                  <Check className="h-5 w-5" />
                </button>
                <button
                  onClick={() => {
                    setEditing(false);
                    setName(user.name);
                    setNameError(null);
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-muted"
                  aria-label="Отмена"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {nameError && <p className="mt-1.5 text-xs text-danger">{nameError}</p>}
            </>
          ) : (
            <button onClick={() => setEditing(true)} className="flex max-w-full items-center gap-2 text-lg font-extrabold">
              <span className="truncate">{user.name}</span> <Pencil className="h-4 w-4 shrink-0 text-muted" />
            </button>
          )}
          <p className="mt-0.5 truncate text-xs text-muted">
            {user.telegramUsername ? `@${user.telegramUsername}` : 'Профиль Telegram'} · с {formatDate(user.createdAt)}
          </p>
          <RankBadge role={user.role} className="mt-2" />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-bg/70 px-4 py-2.5">
        <p className="text-xs text-muted">Заработано всего</p>
        <p className="font-num font-extrabold text-profit">{formatMoney(user.totalEarnings)}</p>
      </div>
    </Card>
  );
};
