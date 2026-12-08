import { Link } from 'react-router-dom';
import { Bike, ClipboardList, Receipt, Store, Users, Wallet } from 'lucide-react';
import StatTile from '../../components/charts/StatTile';
import BarChart from '../../components/charts/BarChart';
import { Badge, ErrorState, Skeleton } from '../../components/ui';
import { STATUS } from '../../features/orders/status';
import { formatNaira } from '../../lib/format';
import { useAdminStats } from './AdminLayout';
import { fmtDate } from './shared';

const dayFmt = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nairaAxis = (k) => (k / 100 >= 1000 ? `₦${Math.round(k / 100000)}k` : `₦${k / 100}`);

export default function AdminOverviewPage() {
  const s = useAdminStats();
  if (s.isLoading) return <div className="grid gap-4 sm:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-28" />)}</div>;
  if (s.isError) return <ErrorState error={s.error} onRetry={s.refetch} />;
  const d = s.data;
  const todo = [
    d.pending.restaurants && [`${d.pending.restaurants} restaurant${d.pending.restaurants > 1 ? 's' : ''} waiting for approval`, '/admin/restaurants'],
    d.pending.riders && [`${d.pending.riders} rider${d.pending.riders > 1 ? 's' : ''} waiting for approval`, '/admin/riders'],
    d.pending.complaints && [`${d.pending.complaints} open complaint${d.pending.complaints > 1 ? 's' : ''}`, '/admin/complaints'],
    d.pending.failedRefunds && [`${d.pending.failedRefunds} failed refund${d.pending.failedRefunds > 1 ? 's' : ''} to retry`, '/admin/payments'],
  ].filter(Boolean);
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Overview</h1>
      <p className="text-ink-500">Live platform numbers. Today means since midnight, Lagos time.</p>
      {todo.length > 0 && (
        <div className="mt-5 rounded-[var(--radius-card)] border border-saffron-300 bg-saffron-100/40 p-4">
          <p className="text-sm font-semibold text-amber-900">Needs your attention</p>
          <ul className="mt-2 space-y-1 text-sm">{todo.map(([t, to]) => <li key={to}><Link to={to} className="font-medium text-brand-700 hover:underline">{t} →</Link></li>)}</ul>
        </div>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile label="Orders today" value={d.today.orders} hint={`${d.today.delivered} delivered`} icon={ClipboardList} />
        <StatTile label="Delivered value today" value={formatNaira(d.today.gmv)} hint="What customers paid" icon={Receipt} />
        <StatTile label="Platform revenue today" value={formatNaira(d.today.revenue)} hint="Commission + service fees" icon={Wallet} />
        <StatTile label="Orders in progress" value={d.activeOrders} hint={Object.entries(d.activeByStatus).map(([k, v]) => `${v} ${STATUS[k]?.label.toLowerCase() ?? k}`).join(' · ') || 'None right now'} icon={ClipboardList} />
        <StatTile label="Riders online" value={d.ridersOnline} icon={Bike} />
        <StatTile label="Accounts" value={Object.values(d.users).reduce((a, b) => a + b, 0)} hint={`${d.users.CUSTOMER ?? 0} customers · ${d.users.VENDOR ?? 0} vendors · ${d.users.RIDER ?? 0} riders`} icon={Users} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_420px]">
        <BarChart title="Delivered order value" subtitle="Last 14 days" format={formatNaira} axisFormat={nairaAxis}
          data={d.daily.map((x) => { const dt = new Date(`${x.date}T00:00:00Z`); return { label: dayFmt.format(dt), short: String(dt.getUTCDate()), value: x.gmv, tooltip: `${formatNaira(x.gmv)} · ${x.orders} orders` }; })} />
        <div className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
          <div className="flex items-center justify-between"><p className="font-bold">Latest orders</p><Link to="/admin/orders" className="text-sm font-semibold text-brand-600">All orders</Link></div>
          <ul className="mt-3 divide-y divide-ink-100 text-sm">
            {d.recentOrders.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5">
                <Store className="h-4 w-4 shrink-0 text-ink-400" />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{o.restaurantName} → {o.deliveryContactName.split(' ')[0]}</p><p className="text-xs text-ink-500">{o.code} · {fmtDate(o.placedAt)}</p></div>
                <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
