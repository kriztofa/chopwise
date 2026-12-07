import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { formatNaira } from '../../lib/format';

const TONE = { DELIVERED: 'success', CANCELLED: 'neutral', FAILED: 'danger' };

export default function RiderDeliveriesPage() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['rider', 'deliveries', page], queryFn: async () => (await api.get('/rider/deliveries', { params: { scope: 'history', page } })).data, placeholderData: (p) => p });
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Past deliveries</h1>
      <p className="text-ink-500">Every delivery you’ve completed or that was cancelled.</p>
      <div className="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-ink-100 bg-white">
        {q.isLoading ? <div className="space-y-2 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} />
          : !q.data.data.length ? <EmptyState icon={History} title="No deliveries yet" message="Your completed deliveries will show here." />
          : (
            <ul className="divide-y divide-ink-100">
              {q.data.data.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{d.restaurantName} → {d.customerName}</p>
                    <p className="text-sm text-ink-500">{d.orderCode} · {d.distanceKm} km · {new Date(d.deliveredAt ?? d.assignedAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                  </div>
                  <Badge tone={TONE[d.status]}>{d.status.charAt(0) + d.status.slice(1).toLowerCase()}</Badge>
                  <span className="w-24 text-right font-semibold tabular-nums">{d.status === 'DELIVERED' ? formatNaira(d.riderEarning) : '—'}</span>
                </li>
              ))}
            </ul>
          )}
      </div>
      {q.data?.meta.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-sm text-ink-500">Page {page} of {q.data.meta.pages}</span>
          <Button variant="outline" size="sm" disabled={page >= q.data.meta.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
