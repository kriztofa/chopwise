import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAdminStats } from './AdminLayout';
import { Badge, Button, SmartImage } from '../../components/ui';
import { APPROVAL_TONE, Chips, DataTable, PageHead, ReasonModal, SearchBox, cap, fmtDate, useAdminAction, useAdminList } from './shared';

export function ApprovalButtons({ status, onApprove, onAsk, busy }) {
  return (
    <div className="flex justify-end gap-1.5">
      {status !== 'APPROVED' && <Button size="sm" loading={busy} onClick={onApprove}>{status === 'PENDING' ? 'Approve' : 'Reinstate'}</Button>}
      {status === 'PENDING' && <Button size="sm" variant="outline" onClick={() => onAsk('REJECTED')}>Reject</Button>}
      {status === 'APPROVED' && <Button size="sm" variant="outline" onClick={() => onAsk('SUSPENDED')}>Suspend</Button>}
    </div>
  );
}

export default function AdminRestaurantsPage() {
  const stats = useAdminStats();
  const { q, params, set } = useAdminList('/restaurants', { status: 'PENDING' });
  const [ask, setAsk] = useState(null); // { id, name, status }
  const act = useAdminAction(({ id, status, reason }) => api.patch(`/admin/restaurants/${id}/status`, { status, ...(reason ? { reason } : {}) }), {
    success: (_, v) => `Restaurant ${v.status === 'APPROVED' ? 'approved' : v.status.toLowerCase()}`, onDone: () => setAsk(null),
  });
  return (
    <div>
      <PageHead title="Restaurants" description="Approve new restaurants before customers can see them. Owners are notified of every decision.">
        <SearchBox value={params.q} onChange={(v) => set('q', v)} placeholder="Name or area" />
      </PageHead>
      <div className="mb-4"><Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['PENDING', 'Awaiting approval', stats.data?.pending.restaurants], ['APPROVED', 'Live'], ['SUSPENDED', 'Suspended'], ['REJECTED', 'Rejected'], ['', 'All']]} /></div>
      <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No restaurants here"
        columns={['Restaurant', 'Owner', 'Location', 'Menu', 'Status', 'Joined', '']}
        row={(r) => (
          <tr key={r.id}>
            <td className="px-4 py-3"><div className="flex items-center gap-3"><SmartImage src={r.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg" /><div><p className="font-semibold">{r.name}</p><p className="text-xs text-ink-500">{r.cuisineTags.join(', ') || 'No cuisines yet'}</p></div></div></td>
            <td className="px-4 py-3">{r.owner.firstName} {r.owner.lastName}<p className="text-xs text-ink-500">{r.owner.email} · {r.owner.phone}</p></td>
            <td className="px-4 py-3">{r.area}, {r.city}</td>
            <td className="px-4 py-3">{r._count.products} dishes{r.status === 'APPROVED' && <Link to={`/restaurants/${r.slug}`} className="block text-xs text-brand-600">View page</Link>}</td>
            <td className="px-4 py-3"><Badge tone={APPROVAL_TONE[r.status]}>{cap(r.status)}</Badge></td>
            <td className="px-4 py-3 text-ink-500">{fmtDate(r.createdAt)}</td>
            <td className="px-4 py-3"><ApprovalButtons status={r.status} busy={act.isPending && act.variables?.id === r.id} onApprove={() => act.mutate({ id: r.id, status: 'APPROVED' })} onAsk={(status) => setAsk({ id: r.id, name: r.name, status })} /></td>
          </tr>
        )} />
      <ReasonModal open={!!ask} title={ask ? `${ask.status === 'REJECTED' ? 'Reject' : 'Suspend'} ${ask.name}?` : ''} message={ask?.status === 'SUSPENDED' ? 'It disappears from the app at once. The owner sees your reason.' : 'The owner sees your reason.'}
        confirm={ask?.status === 'REJECTED' ? 'Reject' : 'Suspend'} loading={act.isPending} onClose={() => setAsk(null)} onSubmit={(reason) => act.mutate({ ...ask, reason })} />
    </div>
  );
}
