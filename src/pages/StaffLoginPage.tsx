import { ArrowLeft, Send, ShieldCheck, Store } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { allOffers } from '@/data/offers';
import { getWebApp } from '@/lib/telegram';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

const TEXT = {
  partner: { title: 'Вход для партнёров', text: 'Здесь бизнес видит свои заявки, подтверждает предоплату и визит клиента.', icon: Store },
  admin: { title: 'Вход администратора', text: 'Все заявки, выплаты, промоутеры и расхождения.', icon: ShieldCheck },
};

export const StaffLoginPage = ({ kind }: { kind: 'partner' | 'admin' }) => {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const offers = allOffers();
  const [businessId, setBusinessId] = useState(offers[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const inTelegram = !!getWebApp();
  const { title, text, icon: Icon } = TEXT[kind];

  const onLogin = async () => {
    setLoading(true);
    try {
      await login(kind, kind === 'admin' ? 'admin' : `partner_${businessId}`);
      navigate(kind === 'admin' ? '/admin' : '/partner', { replace: true });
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
            <Icon className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted">{text}</p>
          {!inTelegram && kind === 'partner' && (
            <label className="mt-5 block">
              <span className="mb-1.5 block text-xs font-semibold text-muted">Демо: от имени какого бизнеса войти</span>
              <select
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
                className="h-12 w-full rounded-2xl border border-line bg-bg px-3 text-[15px] font-semibold text-white outline-none focus:border-cyan/60"
              >
                {offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button block size="lg" className="mt-5" loading={loading} onClick={onLogin} icon={<Send className="h-5 w-5" />}>
            {inTelegram ? 'Войти через Telegram' : 'Войти (демо)'}
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {inTelegram
              ? 'Доступ есть только у Telegram-аккаунтов, которые подключил администратор.'
              : 'В рабочей версии вход откроется только для Telegram-аккаунтов, которые подключил администратор.'}
          </p>
        </Card>
      </div>
    </div>
  );
};
