import { BarChart3, ClipboardList, LayoutDashboard, Store, UtensilsCrossed } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { Alert, Spinner, ErrorState } from '../../components/ui';
import { useVendorLive, useVendorOrders, useVendorRestaurant } from '../../hooks/useVendor';

export default function VendorLayout() {
  useVendorLive();
  const r = useVendorRestaurant();
  const incoming = useVendorOrders('incoming');
  if (r.isLoading) return <Spinner label="Loading your restaurant" />;
  if (r.isError) return <div className="container-page py-10"><ErrorState error={r.error} onRetry={r.refetch} /></div>;
  const status = r.data.status;
  const banner = status === 'PENDING'
    ? <Alert tone="info" className="mb-6"><strong>Awaiting approval.</strong> Set up your menu, hours and photos now. Customers will see your restaurant as soon as an admin approves it.</Alert>
    : status !== 'APPROVED' ? <Alert className="mb-6">Your restaurant is {status.toLowerCase()}. Customers can’t see it. Contact support.</Alert>
    : !r.data.isAcceptingOrders ? <Alert tone="info" className="mb-6">Orders are paused. Customers can browse your menu but can’t order. Turn orders back on in Restaurant.</Alert>
    : null;
  return (
    <DashboardLayout
      subtitle="Restaurant"
      title={r.data.name}
      banner={banner}
      nav={[
        { to: '/vendor', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/vendor/orders', label: 'Orders', icon: ClipboardList, badge: incoming.data?.meta.counts.incoming },
        { to: '/vendor/menu', label: 'Menu', icon: UtensilsCrossed },
        { to: '/vendor/restaurant', label: 'Restaurant', icon: Store },
        { to: '/vendor/reports', label: 'Sales & reports', icon: BarChart3 },
      ]}
    />
  );
}
