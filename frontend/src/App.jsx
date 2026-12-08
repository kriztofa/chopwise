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
import RestaurantPage from './pages/RestaurantPage';
import SearchPage from './pages/SearchPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrdersPage from './pages/OrdersPage';
import OrderDetailPage from './pages/OrderDetailPage';
import PaymentCallbackPage from './pages/payments/PaymentCallbackPage';
import TestCheckoutPage from './pages/payments/TestCheckoutPage';
import AdminLayout from './pages/admin/AdminLayout';
import AdminOverviewPage from './pages/admin/AdminOverviewPage';
import AdminOrdersPage from './pages/admin/AdminOrdersPage';
import AdminRestaurantsPage from './pages/admin/AdminRestaurantsPage';
import AdminRidersPage from './pages/admin/AdminRidersPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage';
import AdminPromotionsPage from './pages/admin/AdminPromotionsPage';
import AdminFeesPage from './pages/admin/AdminFeesPage';
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import AdminComplaintsPage from './pages/admin/AdminComplaintsPage';
import AdminActivityPage from './pages/admin/AdminActivityPage';
import RiderLayout from './pages/rider/RiderLayout';
import RiderHomePage from './pages/rider/RiderHomePage';
import RiderDeliveriesPage from './pages/rider/RiderDeliveriesPage';
import RiderEarningsPage from './pages/rider/RiderEarningsPage';
import VendorLayout from './pages/vendor/VendorLayout';
import VendorOverviewPage from './pages/vendor/VendorOverviewPage';
import VendorOrdersPage from './pages/vendor/VendorOrdersPage';
import VendorMenuPage from './pages/vendor/VendorMenuPage';
import VendorRestaurantPage from './pages/vendor/VendorRestaurantPage';
import VendorReportsPage from './pages/vendor/VendorReportsPage';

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
        </Route>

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
