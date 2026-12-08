import { useState } from 'react';
import { api } from '../../lib/api';
import { useAdminStats } from './AdminLayout';
import { Badge } from '../../components/ui';
import { ApprovalButtons } from './AdminRestaurantsPage';
import { APPROVAL_TONE, Chips, DataTable, PageHead, ReasonModal, SearchBox, cap, fmtDate, useAdminAction, useAdminList } from './shared';

export default function AdminRidersPage() {
  const stats = useAdminStats();
  const { q, params, set } = useAdminList('/riders', { status: 'PENDING' });
  const [ask, setAsk] = useState(null);
  const act = useAdminAction(({ id, status, reason }) => api.patch(`/admin/riders/${id}/status`, { status, ...(reason ? { reason } : {}) }), {
    success: (_, v) => `Rider ${v.status === 'APPROVED' ? 'approved' : v.status.toLowerCase()}`, onDone: () => setAsk(null),
  });
  return (
    <div>
      <PageHead title="Riders" description="Check new riders before they can go online. Suspended riders are taken offline at once.">
        <SearchBox value={params.q} onChange={(v) => set('q', v)} placeholder="Name or email" />
      </PageHead>
      <div className="mb-4"><Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['PENDING', 'Awaiting approval', stats.data?.pending.riders], ['APPROVED', 'Approved'], ['SUSPENDED', 'Suspended'], ['REJECTED', 'Rejected'], ['', 'All']]} /></div>
      <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No riders here"
        columns={['Rider', 'Vehicle', 'Deliveries', 'Rating', 'Status', 'Joined', '']}
        row={(r) => (
          <tr key={r.id}>
            <td className="px-4 py-3"><p className="font-semibold">{r.user.firstName} {r.user.lastName} {r.isOnline && <Badge tone="success" className="ml-1">Online</Badge>}</p><p className="text-xs text-ink-500">{r.user.email} · {r.user.phone}</p></td>
            <td className="px-4 py-3">{cap(r.vehicleType)}{r.plateNumber && <p className="text-xs text-ink-500">{r.plateNumber}</p>}</td>
            <td className="px-4 py-3 tabular-nums">{r._count.deliveries}</td>
            <td className="px-4 py-3">{r.ratingCount ? `${r.ratingAvg.toFixed(1)} (${r.ratingCount})` : '—'}</td>
            <td className="px-4 py-3"><Badge tone={APPROVAL_TONE[r.status]}>{cap(r.status)}</Badge></td>
            <td className="px-4 py-3 text-ink-500">{fmtDate(r.createdAt)}</td>
            <td className="px-4 py-3"><ApprovalButtons status={r.status} busy={act.isPending && act.variables?.id === r.id} onApprove={() => act.mutate({ id: r.id, status: 'APPROVED' })} onAsk={(status) => setAsk({ id: r.id, name: `${r.user.firstName} ${r.user.lastName}`, status })} /></td>
          </tr>
        )} />
      <ReasonModal open={!!ask} title={ask ? `${ask.status === 'REJECTED' ? 'Reject' : 'Suspend'} ${ask.name}?` : ''} message="The rider sees your reason." confirm={ask?.status === 'REJECTED' ? 'Reject' : 'Suspend'}
        loading={act.isPending} onClose={() => setAsk(null)} onSubmit={(reason) => act.mutate({ ...ask, reason })} />
    </div>
  );
}
