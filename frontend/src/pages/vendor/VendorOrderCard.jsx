import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bike, ChefHat, Clock, PackageCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Alert, Badge, Button, Card, Modal } from '../../components/ui';
import { formatNaira } from '../../lib/format';

const LABEL = {
  PAID: ['New', 'brand'], ACCEPTED: ['Accepted', 'brand'], PREPARING: ['Preparing', 'warning'], READY_FOR_PICKUP: ['Ready, waiting for rider', 'success'],
  RIDER_ASSIGNED: ['Rider on the way', 'brand'], PICKED_UP: ['Picked up', 'success'], OUT_FOR_DELIVERY: ['Out for delivery', 'success'],
  DELIVERED: ['Delivered', 'success'], CANCELLED: ['Cancelled', 'danger'], REJECTED: ['Rejected', 'danger'],
};
const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`; };

export default function VendorOrderCard({ order: o }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const act = useMutation({
    mutationFn: ({ action, body }) => api.post(`/vendor/orders/${o.id}/${action}`, body),
    onSuccess: (_r, { action }) => {
      qc.invalidateQueries({ queryKey: ['vendor', 'orders'] });
      setRejecting(false);
      toast({ tone: 'success', title: { accept: 'Order accepted', reject: 'Order rejected', preparing: 'Marked as preparing', ready: 'Marked ready for pickup' }[action] });
    },
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t update order', message: e.message }),
  });
  const [label, tone] = LABEL[o.status] ?? [o.status, 'neutral'];
  const busy = (a) => act.isPending && act.variables?.action === a;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2"><p className="text-lg font-extrabold tracking-tight">{o.code}</p><Badge tone={tone}>{label}</Badge></div>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-500"><Clock className="h-3.5 w-3.5" />{o.status === 'PAID' ? `Paid ${ago(o.paidAt ?? o.placedAt)}` : `Placed ${ago(o.placedAt)}`} · for {o.customerFirstName}</p>
        </div>
        <div className="text-right"><p className="font-bold">{formatNaira(o.subtotal)}</p><p className="text-xs text-ink-500">You earn {formatNaira(o.vendorEarning)}</p></div>
      </div>
      <ul className="mt-4 space-y-1.5 rounded-xl bg-ink-50 p-3 text-sm">
        {o.items.map((i) => (
          <li key={i.id}><span className="font-bold">{i.quantity}×</span> {i.productName}{i.notes && <span className="block pl-6 text-xs text-brand-700">“{i.notes}”</span>}</li>
        ))}
      </ul>
      {o.specialInstructions && <p className="mt-3 rounded-xl bg-saffron-100/60 px-3 py-2 text-sm text-amber-900"><strong>Note:</strong> {o.specialInstructions}</p>}
      {o.rider && <p className="mt-3 flex items-center gap-2 text-sm text-ink-600"><Bike className="h-4 w-4" />{o.rider.name} · <a className="font-semibold hover:underline" href={`tel:${o.rider.phone}`}>{o.rider.phone}</a></p>}
      {o.cancelReason && <p className="mt-3 text-sm text-red-700">Reason: {o.cancelReason}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {o.status === 'PAID' && (<>
          <Button loading={busy('accept')} onClick={() => act.mutate({ action: 'accept' })}>Accept order</Button>
          <Button variant="outline" onClick={() => setRejecting(true)}>Reject</Button>
        </>)}
        {o.status === 'ACCEPTED' && <Button loading={busy('preparing')} onClick={() => act.mutate({ action: 'preparing' })}><ChefHat className="h-4 w-4" />Start preparing</Button>}
        {['ACCEPTED', 'PREPARING'].includes(o.status) && <Button variant={o.status === 'PREPARING' ? 'primary' : 'outline'} loading={busy('ready')} onClick={() => act.mutate({ action: 'ready' })}><PackageCheck className="h-4 w-4" />Ready for pickup</Button>}
      </div>

      <Modal open={rejecting} onClose={() => setRejecting(false)} title="Reject order" size="sm">
        <div className="p-6 pt-10">
          <h2 className="text-xl font-bold">Reject {o.code}?</h2>
          <p className="mt-1 text-sm text-ink-600">The customer is refunded in full and sees your reason.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {['Item out of stock', 'Kitchen too busy', 'Closing soon'].map((r) => <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full bg-ink-100 px-3 py-1.5 text-sm font-medium hover:bg-ink-200">{r}</button>)}
          </div>
          <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" aria-label="Reason" className="mt-3 w-full rounded-xl border border-ink-200 px-4 py-3 text-sm focus:border-brand-400 focus:outline-none" />
          {act.error && <Alert className="mt-3">{act.error.message}</Alert>}
          <div className="mt-4 flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setRejecting(false)}>Back</Button>
            <Button variant="danger" className="flex-1" disabled={reason.trim().length < 3} loading={busy('reject')} onClick={() => act.mutate({ action: 'reject', body: { reason: reason.trim() } })}>Reject order</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
