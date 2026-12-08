import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Badge, Button, ErrorState, Modal, Skeleton } from '../../components/ui';
import { STATUS } from '../../features/orders/status';
import { formatNaira } from '../../lib/format';
import { Chips, DataTable, PageHead, ReasonModal, SearchBox, cap, fmtDate, useAdminAction, useAdminList } from './shared';

const FILTERS = [['', 'All'], ['active', 'In progress'], ['PENDING_PAYMENT', 'Awaiting payment'], ['DELIVERED', 'Delivered'], ['CANCELLED', 'Cancelled'], ['REJECTED', 'Declined']];
const CANCELLABLE = ['PENDING_PAYMENT', 'PAYMENT_FAILED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED'];

function OrderDetail({ id, onClose }) {
  const q = useQuery({ queryKey: ['admin', 'order', id], queryFn: async () => (await api.get(`/admin/orders/${id}`)).data.data });
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancel = useAdminAction((reason) => api.post(`/admin/orders/${id}/cancel`, { reason }), { success: 'Order cancelled', onDone: () => setCancelOpen(false) });
  if (q.isLoading) return <div className="p-6"><Skeleton className="h-64" /></div>;
  if (q.isError) return <div className="p-6"><ErrorState error={q.error} /></div>;
  const o = q.data;
  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center gap-2 pr-10"><h2 className="text-xl font-bold">{o.code}</h2><Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge></div>
      <p className="text-sm text-ink-500">{o.restaurantName} → {o.deliveryContactName} ({o.customer.user.email}) · {fmtDate(o.placedAt)}</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <section>
          <h3 className="text-sm font-semibold text-ink-500">Items</h3>
          <ul className="mt-2 space-y-1 text-sm">{o.items.map((i) => <li key={i.id} className="flex justify-between"><span>{i.quantity} × {i.productName}</span><span className="tabular-nums">{formatNaira(i.lineTotal)}</span></li>)}</ul>
          <dl className="mt-3 space-y-1 border-t border-ink-100 pt-2 text-sm">
            {[['Subtotal', o.subtotal], ['Delivery', o.deliveryFee], ['Service fee', o.serviceFee], ['Discount', -o.discount], ['Total', o.total], ['Commission', o.commissionAmount], ['Vendor earning', o.vendorEarning]].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-ink-500">{k}</dt><dd className="tabular-nums">{formatNaira(v)}</dd></div>)}
          </dl>
        </section>
        <section>
          <h3 className="text-sm font-semibold text-ink-500">Timeline</h3>
          <ol className="mt-2 space-y-1.5 text-sm">{o.statusHistory.map((h) => <li key={h.id}><span className="font-medium">{STATUS[h.status]?.label ?? h.status}</span> <span className="text-ink-400">· {cap(h.actorType)} · {new Date(h.createdAt).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}</span>{h.note && <p className="text-xs text-ink-500">{h.note}</p>}</li>)}</ol>
          {o.delivery && <p className="mt-3 text-sm"><span className="text-ink-500">Delivery:</span> {cap(o.delivery.status)}{o.delivery.rider && ` · ${o.delivery.rider.user.firstName} ${o.delivery.rider.user.lastName} (${o.delivery.rider.user.phone})`} · {o.delivery.distanceKm} km</p>}
        </section>
      </div>
      <section className="mt-5">
        <h3 className="text-sm font-semibold text-ink-500">Payments</h3>
        <ul className="mt-2 space-y-1 text-sm">{o.payments.map((p) => <li key={p.id}><code className="text-xs">{p.reference}</code> · {p.provider} · {cap(p.status)} · {formatNaira(p.amount)}{p.refunds.map((r) => <span key={r.id} className="text-ink-500"> · refund {cap(r.status)}</span>)}</li>)}</ul>
        {!o.payments.length && <p className="text-sm text-ink-500">No payment attempts.</p>}
      </section>
      {CANCELLABLE.includes(o.status) && <Button variant="danger" className="mt-6" onClick={() => setCancelOpen(true)}>Cancel order{o.paymentStatus === 'SUCCESS' ? ' and refund' : ''}</Button>}
      <ReasonModal open={cancelOpen} title={`Cancel ${o.code}?`} message={o.paymentStatus === 'SUCCESS' ? `The customer is refunded ${formatNaira(o.total)} automatically. Everyone on the order is notified.` : 'Everyone on the order is notified.'} confirm="Cancel order" loading={cancel.isPending} onClose={() => setCancelOpen(false)} onSubmit={(r) => cancel.mutate(r)} />
      <div className="mt-2 text-right"><Button variant="ghost" onClick={onClose}>Close</Button></div>
    </div>
  );
}

export default function AdminOrdersPage() {
  const { q, params, set } = useAdminList('/orders', { status: 'active' });
  const [open, setOpen] = useState(null);
  return (
    <div>
      <PageHead title="Orders" description="Every order on the platform. Open one for its timeline, payments and support actions.">
        <SearchBox value={params.q} onChange={(v) => set('q', v)} placeholder="Code, restaurant or customer" />
      </PageHead>
      <div className="mb-4"><Chips label="Status" value={params.status ?? ''} onChange={(v) => set('status', v)} options={FILTERS} /></div>
      <DataTable q={q} page={params.page} onPage={(p) => set('page', p)} empty="No orders match"
        columns={['Order', 'Restaurant', 'Customer', 'Rider', 'Total', 'Status', 'Placed']}
        row={(o) => (
          <tr key={o.id} className="cursor-pointer hover:bg-ink-50" onClick={() => setOpen(o.id)}>
            <td className="px-4 py-3 font-semibold">{o.code}</td>
            <td className="px-4 py-3">{o.restaurantName}</td>
            <td className="px-4 py-3">{o.deliveryContactName}</td>
            <td className="px-4 py-3 text-ink-600">{o.delivery?.rider ? `${o.delivery.rider.user.firstName} ${o.delivery.rider.user.lastName[0]}.` : '—'}</td>
            <td className="px-4 py-3 tabular-nums">{formatNaira(o.total)}</td>
            <td className="px-4 py-3"><Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge></td>
            <td className="px-4 py-3 text-ink-500">{fmtDate(o.placedAt)}</td>
          </tr>
        )} />
      <Modal open={!!open} onClose={() => setOpen(null)} title="Order" size="lg">{open && <OrderDetail id={open} onClose={() => setOpen(null)} />}</Modal>
    </div>
  );
}
