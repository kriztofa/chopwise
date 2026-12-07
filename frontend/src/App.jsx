import { Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute, { GuestOnly } from './features/auth/ProtectedRoute';
import HomePage from './pages/HomePage';
import DesignSystemPage from './pages/DesignSystemPage';
import NotFoundPage from './pages/NotFoundPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import PartnerRestaurantPage from './pages/auth/PartnerRestaurantPage';
import PartnerRiderPage from './pages/auth/PartnerRiderPage';
import AccountPage from './pages/account/AccountPage';
import RoleHomePage from './pages/dashboards/RoleHomePage';

// Route map grows per phase:
//   Phase 3 /restaurants/:slug /cart /checkout /orders /orders/:id
//   Phase 4 /vendor/*   Phase 5 /rider/*   Phase 6 /admin/*
export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="design" element={<DesignSystemPage />} />

        <Route element={<GuestOnly />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="partner/restaurant" element={<PartnerRestaurantPage />} />
          <Route path="partner/rider" element={<PartnerRiderPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route element={<ProtectedRoute roles={['VENDOR']} />}>
          <Route path="vendor" element={<RoleHomePage role="VENDOR" />} />
        </Route>
        <Route element={<ProtectedRoute roles={['RIDER']} />}>
          <Route path="rider" element={<RoleHomePage role="RIDER" />} />
        </Route>
        <Route element={<ProtectedRoute roles={['ADMIN']} />}>
          <Route path="admin" element={<RoleHomePage role="ADMIN" />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
