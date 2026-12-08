import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute, { GuestOnly } from './features/auth/ProtectedRoute';
import HomePage from './pages/HomePage';
const DesignSystemPage = lazy(() => import('./pages/DesignSystemPage'));
import NotFoundPage from './pages/NotFoundPage';
import LoginPage from './pages/auth/LoginPage';
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const PartnerRestaurantPage = lazy(() => import('./pages/auth/PartnerRestaurantPage'));
const PartnerRiderPage = lazy(() => import('./pages/auth/PartnerRiderPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const AccountPage = lazy(() => import('./pages/account/AccountPage'));
const RestaurantPage = lazy(() => import('./pages/RestaurantPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const PaymentCallbackPage = lazy(() => import('./pages/payments/PaymentCallbackPage'));
const TestCheckoutPage = lazy(() => import('./pages/payments/TestCheckoutPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminRestaurantsPage = lazy(() => import('./pages/admin/AdminRestaurantsPage'));
const AdminRidersPage = lazy(() => import('./pages/admin/AdminRidersPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage'));
const AdminPromotionsPage = lazy(() => import('./pages/admin/AdminPromotionsPage'));
const AdminFeesPage = lazy(() => import('./pages/admin/AdminFeesPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminComplaintsPage = lazy(() => import('./pages/admin/AdminComplaintsPage'));
const AdminActivityPage = lazy(() => import('./pages/admin/AdminActivityPage'));
const RiderLayout = lazy(() => import('./pages/rider/RiderLayout'));
const RiderHomePage = lazy(() => import('./pages/rider/RiderHomePage'));
const RiderDeliveriesPage = lazy(() => import('./pages/rider/RiderDeliveriesPage'));
const RiderEarningsPage = lazy(() => import('./pages/rider/RiderEarningsPage'));
const VendorLayout = lazy(() => import('./pages/vendor/VendorLayout'));
const VendorOverviewPage = lazy(() => import('./pages/vendor/VendorOverviewPage'));
const VendorOrdersPage = lazy(() => import('./pages/vendor/VendorOrdersPage'));
const VendorMenuPage = lazy(() => import('./pages/vendor/VendorMenuPage'));
const VendorRestaurantPage = lazy(() => import('./pages/vendor/VendorRestaurantPage'));
const VendorReportsPage = lazy(() => import('./pages/vendor/VendorReportsPage'));

// Route map grows per phase:
//   Phase 4 /vendor/*   Phase 5 /rider/*   Phase 6 /admin/*
export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="design" element={<DesignSystemPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="restaurants/:slug" element={<RestaurantPage />} />

        <Route element={<GuestOnly />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="partner/restaurant" element={<PartnerRestaurantPage />} />
          <Route path="partner/rider" element={<PartnerRiderPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="reset-password" element={<ResetPasswordPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route element={<ProtectedRoute roles={['CUSTOMER']} />}>
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="checkout/callback" element={<PaymentCallbackPage />} />
          <Route path="pay/test/:reference" element={<TestCheckoutPage />} />
        </Route>
        <Route element={<ProtectedRoute roles={['VENDOR']} />}>
          <Route path="vendor" element={<VendorLayout />}>
            <Route index element={<VendorOverviewPage />} />
            <Route path="orders" element={<VendorOrdersPage />} />
            <Route path="menu" element={<VendorMenuPage />} />
            <Route path="restaurant" element={<VendorRestaurantPage />} />
            <Route path="reports" element={<VendorReportsPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute roles={['RIDER']} />}>
          <Route path="rider" element={<RiderLayout />}>
            <Route index element={<RiderHomePage />} />
            <Route path="deliveries" element={<RiderDeliveriesPage />} />
            <Route path="earnings" element={<RiderEarningsPage />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute roles={['ADMIN']} />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
            <Route path="restaurants" element={<AdminRestaurantsPage />} />
            <Route path="riders" element={<AdminRidersPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="promotions" element={<AdminPromotionsPage />} />
            <Route path="fees" element={<AdminFeesPage />} />
            <Route path="payments" element={<AdminPaymentsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="complaints" element={<AdminComplaintsPage />} />
            <Route path="activity" element={<AdminActivityPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
