import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, Receipt, ShoppingBag, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import StatTile from '../../components/charts/StatTile';
import BarChart from '../../components/charts/BarChart';
import { ErrorState, Skeleton } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';

const RANGES = [7, 30, 90];
const dayFmt = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('en-NG', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const nairaAxis = (kobo) => {
  const n = kobo / 100;
  return n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(1)}m` : n >= 1000 ? `₦${Math.round(n / 1000)}k` : `₦${n}`;
};

export default function VendorReportsPage() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['vendor', 'reports', days], queryFn: async () => (await api.get('/vendor/reports', { params: { days } })).data.data, placeholderData: (p) => p });
  const t = q.data;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Sales &amp; reports</h1>
          <p className="text-ink-500">Delivered orders only. Earnings are after the platform commission.</p>
        </div>
        <div role="radiogroup" aria-label="Date range" className="inline-flex rounded-xl border border-ink-200 bg-white p-1">
          {RANGES.map((d) => (
            <button key={d} type="button" role="radio" aria-checked={days === d} onClick={() => setDays(d)}
              className={cn('rounded-lg px-3 py-1.5 text-sm font-medium', days === d ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-50')}>
              {d} days
            </button>
          ))}
        </div>
      </div>

      {q.isError ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.refetch} /></div> : !t ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <div className={cn('transition-opacity', q.isFetching && 'opacity-60')}>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Sales" value={formatNaira(t.totals.sales)} hint={`Food subtotal, last ${days} days`} icon={Receipt} />
            <StatTile label="Your earnings" value={formatNaira(t.totals.earnings)} hint={`${formatNaira(t.totals.commission)} commission`} icon={Wallet} />
            <StatTile label="Delivered orders" value={t.totals.orders.toLocaleString('en-NG')} hint={`Average ${formatNaira(t.totals.averageOrder)}`} icon={ShoppingBag} />
            <StatTile label="Cancelled or rejected" value={t.totals.cancelledOrRejected} hint="Orders that didn’t go through" icon={Ban} />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <BarChart
              title="Daily sales"
              subtitle={`Last ${days} days, Lagos time`}
              data={t.daily.map((d) => {
                const date = new Date(`${d.date}T00:00:00Z`);
                return { label: dayFmt.format(date), short: String(date.getUTCDate()), value: d.sales, tooltip: `${formatNaira(d.sales)} · ${d.orders} order${d.orders === 1 ? '' : 's'}` };
              })}
              format={formatNaira}
              axisFormat={nairaAxis}
            />
            <BarChart
              title="Monthly sales"
              subtitle="Last 12 months"
              data={t.monthly.map((m) => ({ label: monthFmt.format(new Date(`${m.month}-01T00:00:00Z`)), short: monthFmt.format(new Date(`${m.month}-01T00:00:00Z`)).split(' ')[0], value: m.sales, tooltip: `${formatNaira(m.sales)} · ${m.orders} orders` }))}
              format={formatNaira}
              axisFormat={nairaAxis}
            />
          </div>

          <div className="mt-6 rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
            <p className="font-bold">Best sellers</p>
            <p className="text-sm text-ink-500">Top 5 dishes by sales, last {days} days</p>
            {t.topItems.length ? (
              <table className="mt-4 w-full text-sm">
                <thead><tr className="text-left text-ink-500"><th className="py-2 font-medium">Dish</th><th className="py-2 text-right font-medium">Sold</th><th className="py-2 text-right font-medium">Sales</th></tr></thead>
                <tbody>
                  {t.topItems.map((i) => (
                    <tr key={i.name} className="border-t border-ink-100">
                      <td className="py-2.5 font-medium">{i.name}</td>
                      <td className="py-2.5 text-right tabular-nums">{i.quantity}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatNaira(i.sales)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="mt-4 text-sm text-ink-500">No delivered orders in this period yet.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
