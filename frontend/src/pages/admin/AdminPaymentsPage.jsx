import { useState } from 'react';
import { api } from '../../lib/api';
import { Badge, Button } from '../../components/ui';
import { formatNaira } from '../../lib/format';
import { Chips, DataTable, PageHead, SearchBox, cap, fmtDate, useAdminAction, useAdminList } from './shared';

const PAY_TONE = { SUCCESS: 'success', PENDING: 'warning', FAILED: 'danger', ABANDONED: 'neutral', REFUNDED: 'brand', PARTIALLY_REFUNDED: 'brand' };
const REF_TONE = { PENDING: 'warning', PROCESSING: 'warning', PROCESSED: 'success', FAILED: 'danger' };

function Payments() {
  const { q, params, set } = useAdminList('/payments');
  return (<>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['', 'All'], ['SUCCESS', 'Paid'], ['PENDING', 'Pending'], ['FAILED', 'Failed'], ['REFUNDED', 'Refunded']]} />
      <SearchBox value={params.q} onChange={(v) => set('q', v)} placeholder="Reference or order code" />
    </div>
    <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No payments match"
      columns={['Reference', 'Order', 'Provider', 'Method', 'Amount', 'Status', 'Created']}
      row={(p) => (
        <tr key={p.id}>
          <td className="px-4 py-3 font-mono text-xs">{p.reference}</td>
          <td className="px-4 py-3">{p.order.code}<p className="text-xs text-ink-500">{p.order.restaurantName}</p></td>
          <td className="px-4 py-3">{p.provider === 'TEST' ? <Badge tone="warning">Test</Badge> : 'Paystack'}</td>
          <td className="px-4 py-3">{cap(p.method)}{p.channel && <p className="text-xs text-ink-500">{p.channel}</p>}</td>
          <td className="px-4 py-3 tabular-nums">{formatNaira(p.amount)}</td>
          <td className="px-4 py-3"><Badge tone={PAY_TONE[p.status]}>{cap(p.status)}</Badge>{p.gatewayResponse && <p className="mt-0.5 text-xs text-ink-500">{p.gatewayResponse}</p>}</td>
          <td className="px-4 py-3 text-ink-500">{fmtDate(p.createdAt)}</td>
        </tr>
      )} />
  </>);
}

function Refunds() {
  const { q, params, set } = useAdminList('/refunds');
  const retry = useAdminAction((id) => api.post(`/admin/refunds/${id}/retry`), { success: (r) => `Refund ${r.data.data.status.toLowerCase()}` });
  return (<>
    <div className="mb-4"><Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={[['', 'All'], ['FAILED', 'Failed'], ['PENDING', 'Pending'], ['PROCESSING', 'Processing'], ['PROCESSED', 'Done']]} /></div>
    <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No refunds match"
      columns={['Order', 'Payment', 'Amount', 'Reason', 'Status', 'Created', '']}
      row={(r) => (
        <tr key={r.id}>
          <td className="px-4 py-3 font-semibold">{r.payment.order.code}</td>
          <td className="px-4 py-3 font-mono text-xs">{r.payment.reference}</td>
          <td className="px-4 py-3 tabular-nums">{formatNaira(r.amount)}</td>
          <td className="px-4 py-3">{r.reason}</td>
          <td className="px-4 py-3"><Badge tone={REF_TONE[r.status]}>{cap(r.status)}</Badge></td>
          <td className="px-4 py-3 text-ink-500">{fmtDate(r.createdAt)}</td>
          <td className="px-4 py-3 text-right">{['PENDING', 'FAILED'].includes(r.status) && <Button size="sm" variant="outline" loading={retry.isPending && retry.variables === r.id} onClick={() => retry.mutate(r.id)}>Retry</Button>}</td>
        </tr>
      )} />
  </>);
}

export default function AdminPaymentsPage() {
  const [tab, setTab] = useState('payments');
  return (
    <div>
      <PageHead title="Payments" description="Every payment attempt and refund, as verified with the payment provider." />
      <div className="mb-5"><Chips label="View" value={tab} onChange={setTab} options={[['payments', 'Payments'], ['refunds', 'Refunds']]} /></div>
      {tab === 'payments' ? <Payments /> : <Refunds />}
    </div>
  );
}
