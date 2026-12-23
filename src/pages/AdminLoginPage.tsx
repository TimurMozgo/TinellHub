import { ArrowLeft, Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getWebApp } from '@/lib/telegram';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

export const AdminLoginPage = () => {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const inTelegram = !!getWebApp();

  const onLogin = async () => {
    setLoading(true);
    try {
      await login('admin', 'admin');
      navigate('/admin', { replace: true });
    } catch (e) {
      toast.error('Не удалось войти', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-[430px] flex-col px-5 pb-8 pt-[max(20px,env(safe-area-inset-top))]">
      <Link to="/login" className="flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-card text-muted hover:text-white" aria-label="Назад">
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <div className="flex flex-1 flex-col justify-center">
        <Card className="p-5">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan/10 text-cyan">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Вход администратора</h1>
          <p className="mt-1 text-sm text-muted">Офферы, метки, промоутеры, заявки и выплаты.</p>
          <Button block size="lg" className="mt-5" loading={loading} onClick={onLogin} icon={<Send className="h-5 w-5" />}>
            {inTelegram ? 'Войти через Telegram' : 'Войти (демо)'}
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {inTelegram
              ? 'Доступ есть только у Telegram-аккаунтов, которые заранее подключены как администраторы.'
              : 'В рабочей версии вход откроется только для Telegram-аккаунтов, которые заранее подключены как администраторы.'}
          </p>
        </Card>
      </div>
    </div>
  );
};
