import { useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button } from '../../components/ui';
import { Chips, DataTable, PageHead, ReasonModal, SearchBox, cap, fmtDate, useAdminAction, useAdminList } from './shared';

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const { q, params, set } = useAdminList('/users');
  const [ask, setAsk] = useState(null);
  const act = useAdminAction(({ id, status, reason }) => api.patch(`/admin/users/${id}/status`, { status, ...(reason ? { reason } : {}) }), {
    success: (_, v) => (v.status === 'SUSPENDED' ? 'Account suspended and signed out' : 'Account reactivated'), onDone: () => setAsk(null),
  });
  return (
    <div>
      <PageHead title="Users" description="All accounts. Suspending signs the person out everywhere and blocks sign-in.">
        <SearchBox value={params.q} onChange={(v) => set('q', v)} placeholder="Name, email or phone" />
      </PageHead>
      <div className="mb-4 flex flex-wrap gap-4">
        <Chips label="Role" value={params.role ?? ''} onChange={(v) => set('role', v)} options={[['', 'Everyone'], ['CUSTOMER', 'Customers'], ['VENDOR', 'Vendors'], ['RIDER', 'Riders'], ['ADMIN', 'Admins']]} />
        <Chips label="Account status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['', 'Any status'], ['SUSPENDED', 'Suspended']]} />
      </div>
      <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No users match"
        columns={['Name', 'Role', 'Contact', 'Joined', 'Last sign-in', 'Status', '']}
        row={(u) => (
          <tr key={u.id}>
            <td className="px-4 py-3 font-semibold">{u.firstName} {u.lastName}{u.restaurant && <p className="text-xs font-normal text-ink-500">{u.restaurant.name}</p>}</td>
            <td className="px-4 py-3">{cap(u.role)}</td>
            <td className="px-4 py-3">{u.email}<p className="text-xs text-ink-500">{u.phone}</p></td>
            <td className="px-4 py-3 text-ink-500">{fmtDate(u.createdAt)}</td>
            <td className="px-4 py-3 text-ink-500">{fmtDate(u.lastLoginAt)}</td>
            <td className="px-4 py-3"><Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'}>{cap(u.status)}</Badge></td>
            <td className="px-4 py-3 text-right">
              {u.role !== 'ADMIN' && u.id !== me?.id && (u.status === 'ACTIVE'
                ? <Button size="sm" variant="outline" onClick={() => setAsk({ id: u.id, name: `${u.firstName} ${u.lastName}` })}>Suspend</Button>
                : <Button size="sm" loading={act.isPending && act.variables?.id === u.id} onClick={() => act.mutate({ id: u.id, status: 'ACTIVE' })}>Reactivate</Button>)}
            </td>
          </tr>
        )} />
      <ReasonModal open={!!ask} title={ask ? `Suspend ${ask.name}?` : ''} message="They’re signed out everywhere and can’t sign in until reactivated. Riders on a delivery must finish it first."
        confirm="Suspend" loading={act.isPending} onClose={() => setAsk(null)} onSubmit={(reason) => act.mutate({ id: ask.id, status: 'SUSPENDED', reason })} />
    </div>
  );
}
