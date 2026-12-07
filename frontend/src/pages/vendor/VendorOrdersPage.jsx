import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { useVendorOrders } from '../../hooks/useVendor';
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import VendorOrderCard from './VendorOrderCard';
import { cn } from '../../lib/format';

const TABS = [['incoming', 'Incoming'], ['active', 'In progress'], ['history', 'History']];
const EMPTY = { incoming: 'New paid orders appear here instantly.', active: 'Accepted orders you’re working on appear here.', history: 'Completed and cancelled orders appear here.' };

export default function VendorOrdersPage() {
  const [tab, setTab] = useState('incoming');
  const [page, setPage] = useState(1);
  const q = useVendorOrders(tab, page);
  const counts = q.data?.meta.counts;
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Orders</h1>
      <div className="mt-4 inline-flex gap-1 rounded-full bg-ink-100 p-1">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }} className={cn('rounded-full px-4 py-2 text-sm font-semibold', tab === k ? 'bg-white shadow-sm' : 'text-ink-500')}>
            {l}{counts && k !== 'history' && counts[k] > 0 && <span className="ml-1.5 rounded-full bg-brand-500 px-1.5 text-xs text-white">{counts[k]}</span>}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {q.isLoading ? [1, 2].map((i) => <Skeleton key={i} className="h-56" />)
          : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} />
          : q.data.data.length === 0 ? <div className="xl:col-span-2"><EmptyState icon={ClipboardList} title="Nothing here yet" message={EMPTY[tab]} /></div>
          : q.data.data.map((o) => <VendorOrderCard key={o.id} order={o} />)}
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
