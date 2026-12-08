import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, toApiError } from '../../lib/api';
import { Alert, Button, ErrorState, Input, Skeleton } from '../../components/ui';
import { formatNaira } from '../../lib/format';
import { PageHead, fmtDate, useAdminAction } from './shared';

// Form values in naira / percent; the API takes kobo / basis points.
const FIELDS = [
  ['baseDeliveryFee', 'Base delivery fee (₦)', 'naira', 'Covers the first included kilometres'],
  ['includedKm', 'Kilometres included', 'num'],
  ['perKmFee', 'Each extra km (₦)', 'naira'],
  ['minDeliveryFee', 'Minimum delivery fee (₦)', 'naira'],
  ['maxDeliveryFee', 'Maximum delivery fee (₦)', 'naira'],
  ['maxDeliveryKm', 'Furthest delivery (km)', 'num'],
  ['serviceFeeBps', 'Service fee (% of food)', 'pct'],
  ['serviceFeeCap', 'Service fee cap (₦)', 'naira'],
  ['commissionBps', 'Restaurant commission (%)', 'pct', 'Default; a restaurant can have its own rate'],
  ['riderShareBps', 'Rider share of delivery fee (%)', 'pct'],
];
const toForm = (c) => Object.fromEntries(FIELDS.map(([k, , t]) => [k, String(t === 'naira' ? c[k] / 100 : t === 'pct' ? c[k] / 100 : c[k])]));
const toApi = (v) => Object.fromEntries(FIELDS.map(([k, , t]) => [k, t === 'naira' ? Math.round(Number(v[k]) * 100) : t === 'pct' ? Math.round(Number(v[k]) * 100) : Number(v[k])]));

export default function AdminFeesPage() {
  const q = useQuery({ queryKey: ['admin', 'fees'], queryFn: async () => (await api.get('/admin/fees')).data.data });
  const [v, setV] = useState(null);
  const [sample, setSample] = useState({ subtotal: '5000', km: '6' });
  const [error, setError] = useState(null);
  useEffect(() => { if (q.data?.active && !v) setV(toForm(q.data.active)); }, [q.data, v]);
  const preview = useMutation({ mutationFn: async () => (await api.post('/admin/fees/preview', { cfg: toApi(v), subtotal: Math.round(Number(sample.subtotal) * 100), distanceKm: Number(sample.km) })).data.data });
  useEffect(() => { if (v) { const t = setTimeout(() => preview.mutate(), 300); return () => clearTimeout(t); } return undefined; }, [v, sample]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useAdminAction(() => api.put('/admin/fees', toApi(v)), { success: 'New fees are live for new orders', onDone: () => setError(null) });

  if (q.isLoading || !v) return q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : <Skeleton className="h-96" />;
  const p = preview.data;
  return (
    <div>
      <PageHead title="Fees" description="Delivery fee, service fee, commission and rider pay. Changes apply to new orders only; existing orders keep the prices they were placed with." />
      {error && <Alert className="mb-4">{error}</Alert>}
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <form className="grid gap-4 rounded-[var(--radius-card)] border border-ink-100 bg-white p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onError: (err) => setError(toApiError(err).message) }); }}>
          {FIELDS.map(([k, label, , hint]) => <Input key={k} label={label} type="number" min="0" step="any" value={v[k]} hint={hint} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />)}
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={save.isPending}>Save new fees</Button></div>
        </form>
        <div className="space-y-4">
          <div className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
            <p className="font-bold">Try it</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Input label="Food (₦)" type="number" value={sample.subtotal} onChange={(e) => setSample((s) => ({ ...s, subtotal: e.target.value }))} />
              <Input label="Distance (km)" type="number" value={sample.km} onChange={(e) => setSample((s) => ({ ...s, km: e.target.value }))} />
            </div>
            {p && (p.outOfRange ? <p className="mt-3 text-sm text-red-600">Too far: outside the delivery range.</p> : (
              <dl className="mt-4 space-y-1.5 text-sm">
                {[['Delivery fee', p.deliveryFee], ['Service fee', p.serviceFee], ['Customer pays', p.total], ['Restaurant gets', p.vendorEarning], ['Rider gets', p.riderEarning], ['Chopwise keeps', p.platformRevenue]].map(([k, val], i) => (
                  <div key={k} className={`flex justify-between ${i === 2 || i === 5 ? 'border-t border-ink-100 pt-1.5 font-semibold' : ''}`}><dt className="text-ink-600">{k}</dt><dd className="tabular-nums">{formatNaira(val)}</dd></div>
                ))}
              </dl>
            ))}
          </div>
          <div className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
            <p className="font-bold">History</p>
            <ul className="mt-2 space-y-1 text-sm text-ink-600">{q.data.history.map((h) => <li key={h.id}>{fmtDate(h.createdAt)} · base {formatNaira(h.baseDeliveryFee)}, {formatNaira(h.perKmFee)}/km, {h.commissionBps / 100}% commission{h.isActive && <strong className="text-leaf-500"> · live</strong>}</li>)}</ul>
          </div>
        </div>
      </div>
    </div>
  );
}
