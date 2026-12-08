import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Receipt, ShoppingBag, Undo2, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import StatTile from '../../components/charts/StatTile';
import BarChart from '../../components/charts/BarChart';
import { ErrorState, Skeleton } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';
import { Chips, PageHead } from './shared';

const dayFmt = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nairaAxis = (k) => { const n = k / 100; return n >= 1e6 ? `₦${(n / 1e6).toFixed(1)}m` : n >= 1000 ? `₦${Math.round(n / 1000)}k` : `₦${n}`; };

export default function AdminReportsPage() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['admin', 'reports', days], queryFn: async () => (await api.get('/admin/reports', { params: { days } })).data.data, placeholderData: (p) => p });
  const t = q.data;
  const series = (key) => t.daily.map((d) => { const dt = new Date(`${d.date}T00:00:00Z`); return { label: dayFmt.format(dt), short: String(dt.getUTCDate()), value: d[key], tooltip: `${formatNaira(d[key])} · ${d.orders} orders` }; });
  return (
    <div>
      <PageHead title="Revenue" description="From delivered orders. Revenue = commission + service fees + delivery fees kept after rider pay − discounts.">
        <Chips label="Range" value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} />
      </PageHead>
      {q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : !t ? <Skeleton className="h-96" /> : (
        <div className={cn('transition-opacity', q.isFetching && 'opacity-60')}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Delivered order value" value={formatNaira(t.totals.gmv)} hint={`${t.totals.orders} orders · avg ${formatNaira(t.totals.averageOrder)}`} icon={ShoppingBag} />
            <StatTile label="Platform revenue" value={formatNaira(t.totals.revenue)} hint={`${formatNaira(t.totals.commission)} commission · ${formatNaira(t.totals.serviceFees)} service`} icon={Wallet} />
            <StatTile label="Paid to riders" value={formatNaira(t.totals.riderPayouts)} hint={`${formatNaira(t.totals.deliveryMargin)} delivery margin kept`} icon={Receipt} />
            <StatTile label="Refunds" value={formatNaira(t.totals.refunds)} hint={`${t.totals.refundCount} refunds · ${t.totals.cancelledOrRejected} cancelled or declined`} icon={Undo2} />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <BarChart title="Delivered order value" subtitle={`Daily, last ${days} days`} data={series('gmv')} format={formatNaira} axisFormat={nairaAxis} />
            <BarChart title="Platform revenue" subtitle={`Daily, last ${days} days`} data={series('revenue')} format={formatNaira} axisFormat={nairaAxis} />
          </div>
          <div className="mt-6 rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
            <p className="font-bold">Top restaurants</p>
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-ink-500"><th className="py-2 font-medium">Restaurant</th><th className="py-2 text-right font-medium">Orders</th><th className="py-2 text-right font-medium">Food sales</th><th className="py-2 text-right font-medium">Commission</th></tr></thead>
              <tbody>{t.topRestaurants.map((r) => <tr key={r.id} className="border-t border-ink-100"><td className="py-2.5 font-medium">{r.name}</td><td className="py-2.5 text-right tabular-nums">{r.orders}</td><td className="py-2.5 text-right tabular-nums">{formatNaira(r.sales)}</td><td className="py-2.5 text-right tabular-nums">{formatNaira(r.commission)}</td></tr>)}</tbody>
            </table>
            {!t.topRestaurants.length && <p className="mt-3 text-sm text-ink-500">No delivered orders in this period.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
