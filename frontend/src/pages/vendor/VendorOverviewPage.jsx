import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Receipt, Star, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import { useVendorOrders, useVendorRestaurant } from '../../hooks/useVendor';
import StatTile from '../../components/charts/StatTile';
import { Button, EmptyState, Skeleton } from '../../components/ui';
import VendorOrderCard from './VendorOrderCard';
import { formatNaira } from '../../lib/format';

export default function VendorOverviewPage() {
  const r = useVendorRestaurant();
  const report = useQuery({ queryKey: ['vendor', 'reports', 7], queryFn: async () => (await api.get('/vendor/reports', { params: { days: 7 } })).data.data });
  const incoming = useVendorOrders('incoming');
  const t = report.data;
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Good to see you</h1>
      <p className="text-ink-500">{r.data.isOpenNow ? 'You’re open now.' : 'You’re closed right now.'} {r.data.isAcceptingOrders ? 'Orders are on.' : 'Orders are paused.'}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {report.isLoading ? [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />) : t && (<>
          <StatTile label="Today’s sales" value={formatNaira(t.today.sales)} hint={`${t.today.orders} delivered order${t.today.orders === 1 ? '' : 's'}`} icon={Receipt} />
          <StatTile label="Today’s earnings" value={formatNaira(t.today.earnings)} hint="After platform commission" icon={Wallet} />
          <StatTile label="Orders in progress" value={t.activeOrders} hint="Incoming and active" icon={ClipboardList} />
          <StatTile label="Rating" value={r.data.ratingCount ? r.data.ratingAvg.toFixed(1) : '—'} hint={`${r.data.ratingCount} reviews`} icon={Star} />
        </>)}
      </div>
      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-bold">Waiting for you</h2>
        <Link to="/vendor/orders"><Button variant="ghost" size="sm">All orders</Button></Link>
      </div>
      <div className="mt-3 grid gap-4 xl:grid-cols-2">
        {incoming.isLoading ? <Skeleton className="h-48" /> : incoming.data?.data.length
          ? incoming.data.data.slice(0, 4).map((o) => <VendorOrderCard key={o.id} order={o} />)
          : <div className="xl:col-span-2"><EmptyState icon={ClipboardList} title="No new orders" message="We’ll chime and show new orders here the moment they’re paid." /></div>}
      </div>
    </div>
  );
}
