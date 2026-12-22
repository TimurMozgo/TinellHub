import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { GuestRoute, RoleRoute } from './components/layout/Guards';
import { Toaster } from './components/ui/Toaster';
import { getWebApp, initTelegram } from './lib/telegram';
import { BookingStatusPage } from './pages/BookingStatusPage';
import { ClientBookingPage } from './pages/ClientBookingPage';
import { AdminPage } from './pages/AdminPage';
import { PartnerPage } from './pages/PartnerPage';
import { StaffLoginPage } from './pages/StaffLoginPage';
import { CareerPage } from './pages/CareerPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OfferStatsPage } from './pages/OfferStatsPage';
import { OffersPage } from './pages/OffersPage';
import { ProfilePage } from './pages/ProfilePage';
import { WelcomePage } from './pages/WelcomePage';
import { saveInvite, useAuthStore } from './store/authStore';

export const App = () => {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    initTelegram();
    const start = getWebApp()?.initDataUnsafe.start_param;
    const invite = start?.match(/^ref_([A-Za-z0-9]+)$/);
    const offer = start?.match(/^([A-Za-z0-9]+)_([A-Za-z0-9]+?)(?:_f(\d+))?$/);
    if (invite) {
      // Ссылка-приглашение в команду: t.me/TinelHubBot?startapp=ref_ID — запоминаем пригласившего до входа через Telegram
      saveInvite(invite[1]);
    } else if (offer) {
      // Клиент открыл мини-апку оффера: t.me/TinelHubBot?startapp=ID_offer, а по ссылке друга — ID_offer_f4821
      window.location.hash = `#/b/${offer[1]}/${offer[2]}${offer[3] ? `?f=TH-${offer[3]}` : ''}`;
    }
    bootstrap();
  }, [bootstrap]);

  return (
    <HashRouter>
      <Toaster />
      <Routes>
        <Route path="/login" element={<GuestRoute><WelcomePage /></GuestRoute>} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/partner/login" element={<GuestRoute><StaffLoginPage kind="partner" /></GuestRoute>} />
        <Route path="/admin/login" element={<GuestRoute><StaffLoginPage kind="admin" /></GuestRoute>} />
        {/* Публичные экраны клиента: запись по ссылке промоутера, статус заявки и опрос */}
        <Route path="/b/:ref/:code" element={<ClientBookingPage />} />
        <Route path="/booking/:number" element={<BookingStatusPage />} />
        {/* Кабинеты партнёра и админа: у каждой роли свой вход */}
        <Route path="/partner" element={<RoleRoute kind="partner"><PartnerPage /></RoleRoute>} />
        <Route path="/admin" element={<RoleRoute kind="admin"><AdminPage /></RoleRoute>} />
        <Route
          element={
            <RoleRoute kind="promoter">
              <AppLayout />
            </RoleRoute>
          }
        >
          {/* «Сохранённые» — вкладка каталога */}
          {['/offers', '/folder'].map((path) => (
            <Route key={path} path={path} element={<OffersPage />} />
          ))}
          <Route path="/career" element={<CareerPage />} />
          {/* Разделы профиля открываются плашкой поверх него */}
          {['/profile', '/bookings', '/stats', '/wallet', '/settings'].map((path) => (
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
