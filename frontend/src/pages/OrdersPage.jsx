import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Receipt, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, SmartImage } from '../components/ui';
import { STATUS } from '../features/orders/status';
import { useReorder } from '../features/orders/useReorder';
import { cn, formatNaira } from '../lib/format';

const fmtDate = (d) => new Date(d).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function OrdersPage() {
  const [scope, setScope] = useState('active');
  const [page, setPage] = useState(1);
  const reorder = useReorder();
  const q = useQuery({
    queryKey: ['orders', scope, page],
    queryFn: async () => (await api.get('/orders', { params: { scope, page, limit: 10 } })).data,
    refetchInterval: scope === 'active' ? 30_000 : false,
  });

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Your orders</h1>
      <div className="mt-6 inline-flex gap-1 rounded-full bg-ink-100 p-1">
        {[['active', 'Active'], ['past', 'Past orders']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setScope(k); setPage(1); }} className={cn('rounded-full px-5 py-2 text-sm font-semibold', scope === k ? 'bg-white shadow-sm' : 'text-ink-500')}>{l}</button>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {q.isLoading ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)
          : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} />
          : q.data.data.length === 0 ? (
            <EmptyState icon={Receipt} title={scope === 'active' ? 'No active orders' : 'No past orders yet'} message={scope === 'active' ? 'When you place an order, you can follow it here.' : 'Your delivered and cancelled orders will appear here.'} action={<Link to="/"><Button>Order food</Button></Link>} />
          ) : q.data.data.map((o) => (
            <Card key={o.id} className="flex flex-wrap items-center gap-4 p-4 sm:flex-nowrap">
              <SmartImage src={o.restaurant.logoUrl || o.restaurant.coverUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl" />
              <Link to={`/orders/${o.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{o.restaurantName}</p>
                  <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>
                </div>
                <p className="mt-0.5 truncate text-sm text-ink-500">{o.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}</p>
                <p className="text-xs text-ink-400">{o.code} · {fmtDate(o.placedAt)} · {formatNaira(o.total)}</p>
              </Link>
              <div className="flex shrink-0 items-center gap-2">
                {scope === 'past' && <Button variant="outline" size="sm" loading={reorder.isPending && reorder.variables === o.id} onClick={() => reorder.mutate(o.id)}><RotateCcw className="h-4 w-4" />Reorder</Button>}
                <Link to={`/orders/${o.id}`} aria-label={`Open order ${o.code}`} className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink-100"><ChevronRight className="h-5 w-5 text-ink-400" /></Link>
              </div>
            </Card>
          ))}
      </div>
      {q.data?.meta.pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-sm text-ink-500">Page {page} of {q.data.meta.pages}</span>
          <Button variant="outline" size="sm" disabled={page >= q.data.meta.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
