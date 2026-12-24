import { Bell, ChevronRight, GraduationCap, LogOut, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { useTourStore } from '@/store/tourStore';

/** Уведомления, обучение и выход: плашка в кабинете */
export const SettingsPanel = () => {
  const logout = useAuthStore((s) => s.logout);
  const { data, updateSettings, clear } = useAppStore();
  const startTour = useTourStore((s) => s.start);
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const onConfirm = async () => {
    setBusy(true);
    await logout();
    clear();
    navigate('/login', { replace: true });
    setBusy(false);
    setConfirm(false);
  };

  return (
    <div>
      <Card className="divide-y divide-white/5 !p-0">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Bell className="h-5 w-5 text-cyan" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Уведомления о заявках</p>
            <p className="text-xs text-muted">Toast при новых заявках клиентов</p>
          </div>
          <Toggle label="Уведомления" checked={data?.settings.notifications ?? true} onChange={(v) => updateSettings({ notifications: v })} />
        </div>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Smartphone className="h-5 w-5 text-cyan" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Виброотклик</p>
            <p className="text-xs text-muted">Haptic feedback в Telegram</p>
          </div>
          <Toggle label="Виброотклик" checked={data?.settings.haptics ?? true} onChange={(v) => updateSettings({ haptics: v })} />
        </div>
        <button onClick={startTour} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-white/5">
          <GraduationCap className="h-5 w-5 text-cyan" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Смотреть обучение</p>
            <p className="text-xs text-muted">Показать все разделы ещё раз</p>
          </div>
          <ChevronRight className="h-4 w-4 text-muted" />
        </button>
      </Card>

      <Button block size="lg" variant="danger" className="mt-4" icon={<LogOut className="h-5 w-5" />} onClick={() => setConfirm(true)}>
        Выйти из аккаунта
      </Button>

      <BottomSheet open={confirm} onClose={() => setConfirm(false)} title="Выйти из аккаунта?">
        <p className="text-sm text-muted">
          Данные сохранятся на этом устройстве — вы сможете войти снова в любой момент.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" loading={busy} onClick={onConfirm}>
            Выйти
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
};
