import { BadgeCheck, Link2, Send, ShieldCheck, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { BRAND, LogoMark } from '@/components/ui/Logo';
import { allOffers } from '@/data/offers';
import { getWebApp, haptic } from '@/lib/telegram';
import { api } from '@/services/api';
import { sellerRange } from '@/services/calc';
import { DEMO_PROMOTER, DEMO_PROMOTERS } from '@/services/seed';
import { pendingInvite, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

const features = () => [
  {
    icon: Link2,
    title: 'Одна ссылка — ваш клиент',
    text: 'Делитесь персональной ссылкой на оффер. Клиент закрепляется за вами автоматически, без кодов.',
  },
  {
    icon: TrendingUp,
    title: `${sellerRange(allOffers())} с каждой продажи`,
    text: 'С ранга Лидер ещё и доля с продаж вашей команды.',
  },
  {
    icon: BadgeCheck,
    title: 'Прозрачные статусы',
    text: 'По каждому клиенту видно, где он сейчас: ожидание, в работе, завершено.',
  },
];

/** Стартовый экран: логотип, коротко о платформе и вход промоутера. У админа свой вход */
export const WelcomePage = () => {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/offers';
  const [demoId, setDemoId] = useState(DEMO_PROMOTER);
  const [loading, setLoading] = useState(false);
  const [inviter, setInviter] = useState<string | null>(null);
  const inTelegram = !!getWebApp();

  useEffect(() => {
    const ref = pendingInvite();
    if (ref) api.auth.inviter(ref).then(setInviter);
  }, []);

  const onLogin = async () => {
    setLoading(true);
    try {
      await login('promoter', demoId);
      haptic('success');
      navigate(from, { replace: true });
    } catch (e) {
      haptic('error');
      toast.error('Не удалось войти', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative mx-auto flex min-h-screen max-w-[430px] flex-col overflow-hidden px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))]">
      {/* фон: мягкое неоновое свечение */}
      <div className="pointer-events-none absolute -right-40 -top-40 h-[440px] w-[440px] ambient animate-glowPulse rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.22),transparent_70%)]" />
      <div className="pointer-events-none absolute -left-44 top-52 h-[400px] w-[400px] ambient animate-glowPulse rounded-full bg-[radial-gradient(circle,rgba(43,127,255,0.24),transparent_70%)] [animation-delay:1.2s]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'radial-gradient(circle at 50% 22%, black, transparent 70%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 22%, black, transparent 70%)',
        }}
      />

      <div className="relative flex flex-1 flex-col">
        {/* логотип */}
        <div className="mt-6 flex justify-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <div className="ambient absolute inset-0 animate-orbit rounded-full border border-dashed border-cyan/30" />
            <div className="absolute inset-4 rounded-full border border-electric/20" />
            <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan shadow-glow" />
            <LogoMark className="ambient relative h-20 w-20 animate-float" />
          </div>
        </div>

        <div className="mt-6 animate-fadeUp text-center">
          <h1 className="text-[32px] font-semibold leading-none tracking-[0.14em]">{BRAND}</h1>
          <p className="mx-auto mt-3 max-w-[300px] text-[15px] leading-relaxed text-white/75">
            Рекомендуйте проверенные места и услуги и зарабатывайте на каждой продаже
          </p>
        </div>

        <div className="mt-8 space-y-2.5">
          {features().map((f, i) => (
            <div
              key={f.title}
              className="flex animate-fadeUp items-start gap-3 surface rounded-2xl p-3.5"
              style={{ animationDelay: `${120 + i * 110}ms` }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan/10 text-cyan ring-1 ring-cyan/25">
                <f.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-bold">{f.title}</p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{f.text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          {inviter && (
            <p className="mb-3 text-center text-sm text-white/80">
              Вас пригласил <span className="font-bold text-cyan">{inviter}</span>
            </p>
          )}
          {!inTelegram && (
            <label className="mb-3 block">
              <span className="mb-1.5 block text-xs font-semibold text-muted">Демо-профиль, под которым войти</span>
              <select
                value={demoId}
                onChange={(e) => setDemoId(e.target.value)}
                className="h-12 w-full rounded-2xl border border-line bg-card px-3 text-[15px] font-semibold text-white outline-none focus:border-cyan/60"
              >
                {DEMO_PROMOTERS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            block
            size="lg"
            loading={loading}
            onClick={onLogin}
            icon={<Send className="h-5 w-5" />}
            className="!text-white [--edge:#14699B] [--face:linear-gradient(#2AABEE,#2AABEE)] [--glow:rgba(42,171,238,0.35)]"
          >
            Войти через Telegram
          </Button>
          <p className="mt-3 text-center text-xs leading-relaxed text-muted">
            {inTelegram
              ? 'Без паролей и регистрации: профиль берётся из вашего Telegram'
              : 'Демо-режим: вне Telegram откроется выбранный профиль'}
          </p>
          <p className="mt-5 flex justify-center gap-5 text-xs">
            <Link to="/admin/login" className="inline-flex items-center gap-1 py-1 font-semibold text-white/70 hover:text-cyan">
              <ShieldCheck className="h-3.5 w-3.5" /> Администратор
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
