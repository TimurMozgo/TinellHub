import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LogoMark } from '@/components/ui/Logo';
import { useAuthStore } from '@/store/authStore';
import type { AccountKind } from '@/types';

const Splash = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4">
    <LogoMark className="h-16 w-16 animate-pulse" />
    <Loader2 className="h-5 w-5 animate-spin text-cyan" />
  </div>
);

const HOME: Record<AccountKind, string> = { promoter: '/offers', partner: '/partner', admin: '/admin' };
const LOGIN: Record<AccountKind, string> = { promoter: '/login', partner: '/partner/login', admin: '/admin/login' };

/** Пускает только свою роль: остальных отправляет в их собственный кабинет или на вход */
export const RoleRoute = ({ kind, children }: { kind: AccountKind; children: ReactNode }) => {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === 'idle' || status === 'checking') return <Splash />;
  if (status !== 'authenticated' || !user) return <Navigate to={LOGIN[kind]} replace state={{ from: location.pathname }} />;
  if (user.kind !== kind) return <Navigate to={HOME[user.kind]} replace />;
  return <>{children}</>;
};

export const GuestRoute = ({ children }: { children: ReactNode }) => {
  const { status, user } = useAuthStore();
  if (status === 'idle' || status === 'checking') return <Splash />;
  if (status === 'authenticated' && user) return <Navigate to={HOME[user.kind]} replace />;
  return <>{children}</>;
};
