import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, Route, Star, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import StatTile from '../../components/charts/StatTile';
import BarChart from '../../components/charts/BarChart';
import { ErrorState, Skeleton } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';

const dayFmt = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nairaAxis = (k) => (k / 100 >= 1000 ? `₦${Math.round(k / 100000)}k` : `₦${k / 100}`);

export default function RiderEarningsPage() {
  const [days, setDays] = useState(7);
  const q = useQuery({ queryKey: ['rider', 'earnings', days], queryFn: async () => (await api.get('/rider/earnings', { params: { days } })).data.data, placeholderData: (p) => p });
  const t = q.data;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold tracking-tight">Earnings</h1><p className="text-ink-500">Your share of delivery fees for completed deliveries.</p></div>
        <div role="radiogroup" aria-label="Date range" className="inline-flex rounded-xl border border-ink-200 bg-white p-1">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" role="radio" aria-checked={days === d} onClick={() => setDays(d)} className={cn('rounded-lg px-3 py-1.5 text-sm font-medium', days === d ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-50')}>{d} days</button>
          ))}
        </div>
      </div>
      {q.isError ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.refetch} /></div> : !t ? <Skeleton className="mt-6 h-64" /> : (
        <div className={cn('transition-opacity', q.isFetching && 'opacity-60')}>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Earned" value={formatNaira(t.totals.earnings)} hint={`Last ${days} days`} icon={Wallet} />
            <StatTile label="Deliveries" value={t.totals.deliveries} hint={`Average ${formatNaira(t.totals.average)}`} icon={Bike} />
            <StatTile label="Distance" value={`${t.totals.distanceKm} km`} hint="Restaurant to customer" icon={Route} />
            <StatTile label="Rating" value={t.rating.count ? t.rating.avg.toFixed(1) : '—'} hint={`${t.rating.count} ratings`} icon={Star} />
          </div>
          <div className="mt-6">
            <BarChart title="Daily earnings" subtitle={`Last ${days} days, Lagos time`} format={formatNaira} axisFormat={nairaAxis}
              data={t.daily.map((d) => { const date = new Date(`${d.date}T00:00:00Z`); return { label: dayFmt.format(date), short: String(date.getUTCDate()), value: d.earnings, tooltip: `${formatNaira(d.earnings)} · ${d.deliveries} deliver${d.deliveries === 1 ? 'y' : 'ies'}` }; })} />
          </div>
          <div className="mt-6 rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
            <p className="font-bold">Recent payouts</p>
            {t.recent.length ? (
              <ul className="mt-3 divide-y divide-ink-100 text-sm">
                {t.recent.map((r, i) => <li key={i} className="flex justify-between py-2.5"><span>{r.description} <span className="text-ink-400">· {new Date(r.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}</span></span><span className="font-semibold tabular-nums">{formatNaira(r.amount)}</span></li>)}
              </ul>
            ) : <p className="mt-3 text-sm text-ink-500">No earnings in this period yet.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
