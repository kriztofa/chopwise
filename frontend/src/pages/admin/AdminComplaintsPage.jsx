import { useState } from 'react';
import { api } from '../../lib/api';
import { Badge, Button, ErrorState, Modal, Skeleton } from '../../components/ui';
import { useAdminStats } from './AdminLayout';
import { Chips, PageHead, cap, fmtDate, useAdminAction, useAdminList } from './shared';

const TONE = { OPEN: 'warning', IN_REVIEW: 'brand', RESOLVED: 'success', REJECTED: 'neutral' };

function Resolve({ c, onDone }) {
  const [text, setText] = useState(c.resolution ?? '');
  const act = useAdminAction((body) => api.patch(`/admin/complaints/${c.id}`, body), { success: (_, b) => `Marked ${b.status.toLowerCase().replace('_', ' ')}`, onDone });
  return (
    <div className="p-6">
      <h2 className="pr-10 text-lg font-bold">{c.subject}</h2>
      <p className="text-sm text-ink-500">{c.raisedBy.firstName} {c.raisedBy.lastName} ({cap(c.raisedBy.role)}, {c.raisedBy.email}) · {fmtDate(c.createdAt)}{c.order && ` · order ${c.order.code} at ${c.order.restaurantName}`}</p>
      <p className="mt-4 whitespace-pre-wrap rounded-xl bg-ink-50 p-4 text-sm">{c.description}</p>
      <label htmlFor="res" className="mt-4 block text-sm font-medium">Reply to {c.raisedBy.firstName} (sent when you resolve or close)</label>
      <textarea id="res" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 w-full rounded-xl border border-ink-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none" />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {c.status === 'OPEN' && <Button variant="outline" loading={act.isPending && act.variables?.status === 'IN_REVIEW'} onClick={() => act.mutate({ status: 'IN_REVIEW' })}>Start review</Button>}
        <Button variant="outline" disabled={text.trim().length < 3} loading={act.isPending && act.variables?.status === 'REJECTED'} onClick={() => act.mutate({ status: 'REJECTED', resolution: text.trim() })}>Close without action</Button>
        <Button disabled={text.trim().length < 3} loading={act.isPending && act.variables?.status === 'RESOLVED'} onClick={() => act.mutate({ status: 'RESOLVED', resolution: text.trim() })}>Resolve</Button>
      </div>
    </div>
  );
}

export default function AdminComplaintsPage() {
  const stats = useAdminStats();
  const { q, params, set } = useAdminList('/complaints', { status: 'OPEN' });
  const [open, setOpen] = useState(null);
  return (
    <div>
      <PageHead title="Complaints" description="Problems reported by customers, restaurants and riders. Your reply is sent to them as a notification." />
      <div className="mb-4"><Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['OPEN', 'Open', stats.data?.pending.complaints], ['IN_REVIEW', 'In review'], ['RESOLVED', 'Resolved'], ['REJECTED', 'Closed'], ['', 'All']]} /></div>
      {q.isLoading ? <Skeleton className="h-64" /> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
        <ul className="space-y-3">
          {q.data.data.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(c)} className="w-full rounded-[var(--radius-card)] border border-ink-100 bg-white p-4 text-left hover:border-ink-200">
                <div className="flex items-start justify-between gap-3"><p className="font-semibold">{c.subject}</p><Badge tone={TONE[c.status]}>{cap(c.status)}</Badge></div>
                <p className="mt-1 line-clamp-2 text-sm text-ink-600">{c.description}</p>
                <p className="mt-2 text-xs text-ink-500">{c.raisedBy.firstName} {c.raisedBy.lastName} · {cap(c.raisedBy.role)} · {fmtDate(c.createdAt)}{c.order && ` · ${c.order.code}`}</p>
              </button>
            </li>
          ))}
          {!q.data.data.length && <p className="text-sm text-ink-500">Nothing here.</p>}
        </ul>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title="Complaint" size="lg">{open && <Resolve c={open} onDone={() => setOpen(null)} />}</Modal>
    </div>
  );
}
