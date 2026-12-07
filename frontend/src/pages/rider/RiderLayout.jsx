import { History, Home, Wallet } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { Alert, ErrorState, Spinner } from '../../components/ui';
import { useRiderLive, useRiderMe } from '../../hooks/useRider';

export default function RiderLayout() {
  useRiderLive();
  const me = useRiderMe();
  if (me.isLoading) return <Spinner label="Loading your rider profile" />;
  if (me.isError) return <div className="container-page py-10"><ErrorState error={me.error} onRetry={me.refetch} /></div>;
  const r = me.data;
  const banner = r.status === 'PENDING'
    ? <Alert tone="info" className="mb-6"><strong>Awaiting approval.</strong> An admin checks new riders before they can go online. We’ll notify you when you’re approved.</Alert>
    : r.status !== 'APPROVED' ? <Alert className="mb-6">Your rider account is {r.status.toLowerCase()}. Contact support.</Alert> : null;
  return (
    <DashboardLayout
      subtitle="Rider"
      title={r.name}
      banner={banner}
      nav={[
        { to: '/rider', label: 'Home', icon: Home, end: true, badge: r.offers.length || undefined },
        { to: '/rider/deliveries', label: 'Deliveries', icon: History },
        { to: '/rider/earnings', label: 'Earnings', icon: Wallet },
      ]}
    />
  );
}
