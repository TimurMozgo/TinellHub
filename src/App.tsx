import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { GuestRoute, RoleRoute } from './components/layout/Guards';
import { Toaster } from './components/ui/Toaster';
import { getWebApp, initTelegram } from './lib/telegram';
import { AdminPage } from './pages/AdminPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { CareerPage } from './pages/CareerPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OfferStatsPage } from './pages/OfferStatsPage';
import { OffersPage } from './pages/OffersPage';
import { ProfilePage } from './pages/ProfilePage';
import { SavedPage } from './pages/SavedPage';
import { WelcomePage } from './pages/WelcomePage';
import { saveInvite, useAuthStore } from './store/authStore';

export const App = () => {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    initTelegram();
    const start = getWebApp()?.initDataUnsafe.start_param;
    const invite = start?.match(/^ref_([A-Za-z0-9]+)$/);
    if (invite) {
      // Ссылка-приглашение в команду: startapp=ref_ID — запоминаем пригласившего до входа через Telegram
      saveInvite(invite[1]);
    }
    bootstrap();
  }, [bootstrap]);

  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Toaster />
      <Routes>
        <Route path="/login" element={<GuestRoute><WelcomePage /></GuestRoute>} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        {/* Хаб только для промоутеров и админа. Клиент и партнёр работают в мини-аппе партнёра */}
        <Route path="/admin/login" element={<GuestRoute><AdminLoginPage /></GuestRoute>} />
        <Route path="/admin" element={<RoleRoute kind="admin"><AdminPage /></RoleRoute>} />
        <Route
          element={
            <RoleRoute kind="promoter">
              <AppLayout />
            </RoleRoute>
          }
        >
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/folder" element={<SavedPage />} />
          <Route path="/career" element={<CareerPage />} />
          {/* Разделы кабинета открываются плашкой поверх него */}
          {['/profile', '/links', '/bookings', '/stats', '/wallet', '/settings'].map((path) => (
            <Route key={path} path={path} element={<ProfilePage />} />
          ))}
          <Route path="/stats/:offerId" element={<OfferStatsPage />} />
          {/* «Главная» временно убрана, старые ссылки ведут в офферы */}
          <Route path="/dashboard" element={<Navigate to="/offers" replace />} />
        </Route>
        <Route path="/" element={<Navigate to="/offers" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </HashRouter>
  );
};
