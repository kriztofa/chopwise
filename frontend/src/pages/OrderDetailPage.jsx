import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bike, CheckCircle2, Circle, Phone, RotateCcw, Star, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { Alert, Badge, Button, Card, ErrorState, Modal, Skeleton } from '../components/ui';
import { STATUS, STEPS } from '../features/orders/status';
import { useReorder } from '../features/orders/useReorder';
import PayNowCard from '../features/payments/PayNowCard';
import LiveTracking from '../features/orders/LiveTracking';
import ReportProblem from '../features/orders/ReportProblem';
import { useToast } from '../context/ToastContext';
import { cn, formatNaira } from '../lib/format';

const time = (d) => new Date(d).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

function Stars({ value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)}>
          <Star className={cn('h-8 w-8 transition', n <= value ? 'fill-saffron-400 text-saffron-400' : 'text-ink-200 hover:text-saffron-300')} />
        </button>
      ))}
    </div>
  );
}

function ReviewCard({ order, onDone }) {
  const [food, setFood] = useState(0);
  const [rider, setRider] = useState(0);
  const [comment, setComment] = useState('');
  const m = useMutation({
    mutationFn: () => api.post(`/orders/${order.id}/review`, { restaurantRating: food, ...(rider ? { riderRating: rider } : {}), ...(comment.trim() ? { comment: comment.trim() } : {}) }),
    onSuccess: onDone,
  });
  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold">How was your order?</h2>
      <div className="mt-4 space-y-4">
        <div><p className="mb-1 text-sm font-medium text-ink-700">Food from {order.restaurantName}</p><Stars value={food} onChange={setFood} label="Restaurant rating" /></div>
        {order.delivery?.rider && <div><p className="mb-1 text-sm font-medium text-ink-700">Delivery by {order.delivery.rider.firstName}</p><Stars value={rider} onChange={setRider} label="Rider rating" /></div>}
        <textarea rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell others what you thought (optional)" aria-label="Comment"
          className="w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        {m.error && <Alert>{m.error.message}</Alert>}
        <Button disabled={!food} loading={m.isPending} onClick={() => m.mutate()}>Submit rating</Button>
      </div>
    </Card>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const reorder = useReorder();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const q = useQuery({
    queryKey: ['order', id],
    queryFn: async () => (await api.get(`/orders/${id}`)).data.data,
    refetchInterval: (query) => (['DELIVERED', 'CANCELLED', 'REJECTED'].includes(query.state.data?.status) ? false : 20_000),
  });
  const cancel = useMutation({
    mutationFn: () => api.post(`/orders/${id}/cancel`, reason.trim() ? { reason: reason.trim() } : {}),
    onSuccess: (r) => { qc.setQueryData(['order', id], r.data.data); qc.invalidateQueries({ queryKey: ['orders'] }); setCancelOpen(false); toast({ tone: 'success', title: 'Order cancelled' }); },
  });

  if (q.isLoading) return <div className="container-page py-10"><Skeleton className="h-96" /></div>;
  if (q.isError) return <div className="container-page py-10"><ErrorState title={q.error.status === 404 ? 'Order not found' : 'Couldn’t load order'} error={q.error} onRetry={q.error.status === 404 ? undefined : q.refetch} /></div>;
  const o = q.data;
  const reached = new Map(o.statusHistory.map((h) => [h.status, h.createdAt]));
  const ended = ['CANCELLED', 'REJECTED'].includes(o.status);
  const payable = ['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(o.status);

  return (
    <div className="container-page py-10">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-4 w-4" />All orders</Link>
      {params.get('placed') && o.status === 'PENDING_PAYMENT' && <Alert tone="success" className="mt-4">Order {o.code} placed! Pay below so {o.restaurantName} can start cooking.</Alert>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">{o.restaurantName}</h1>
        <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>
      </div>
      <p className="mt-1 text-sm text-ink-500">Order {o.code} · placed {new Date(o.placedAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {payable && <PayNowCard order={o} />}
          <LiveTracking order={o} />
          <Card className="p-6">
            <h2 className="text-lg font-bold">Order progress</h2>
            {ended ? (
              <div className="mt-4 flex gap-3 rounded-xl bg-red-50 p-4 text-red-800">
                <XCircle className="h-5 w-5 shrink-0" />
                <div><p className="font-semibold">{STATUS[o.status].label}{o.cancelledAt && ` at ${time(o.cancelledAt)}`}</p>{o.cancelReason && <p className="text-sm">{o.cancelReason}</p>}
                  {o.paymentStatus === 'REFUNDED' && <p className="mt-1 text-sm">{formatNaira(o.total)} has been refunded to your payment method. Banks can take a few working days to show it.</p>}
                  {o.paymentStatus === 'SUCCESS' && <p className="mt-1 text-sm">A refund of {formatNaira(o.total)} is being processed.</p>}</div>
              </div>
            ) : (
              <ol className="mt-5">
                {STEPS.map(([status, label], i) => {
                  const at = reached.get(status);
                  const current = o.status === status;
                  return (
                    <li key={status} className="relative flex gap-3 pb-5 last:pb-0">
                      {i < STEPS.length - 1 && <span className={cn('absolute left-[11px] top-6 h-full w-0.5', reached.has(STEPS[i + 1][0]) ? 'bg-leaf-500' : 'bg-ink-100')} aria-hidden />}
                      {at ? <CheckCircle2 className={cn('relative h-6 w-6 shrink-0', current ? 'text-brand-500' : 'text-leaf-500')} /> : <Circle className="relative h-6 w-6 shrink-0 text-ink-200" />}
                      <div className="flex flex-1 justify-between gap-3">
                        <span className={cn('text-sm', at ? 'font-semibold text-ink-900' : 'text-ink-400', current && 'text-brand-600')}>{label}</span>
                        {at && <span className="text-xs text-ink-400">{time(at)}</span>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          {o.delivery?.rider && (
            <Card className="flex items-center gap-4 p-5">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand-600"><Bike className="h-6 w-6" /></div>
              <div className="flex-1"><p className="font-bold">{o.delivery.rider.firstName} is delivering your order</p>{o.delivery.confirmationCode && <p className="text-sm text-ink-600">Give this code at handover: <strong className="tracking-widest">{o.delivery.confirmationCode}</strong></p>}</div>
              {o.delivery.rider.phone && <a href={`tel:${o.delivery.rider.phone}`} className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-ink-200 hover:bg-ink-50" aria-label="Call rider"><Phone className="h-4 w-4" /></a>}
            </Card>
          )}

          {o.canReview && <ReviewCard order={o} onDone={() => { q.refetch(); toast({ tone: 'success', title: 'Thanks for your rating!' }); }} />}
          {o.review && (
            <Card className="p-6">
              <h2 className="font-bold">Your rating</h2>
              <p className="mt-2 flex items-center gap-1 text-sm">{Array.from({ length: o.review.restaurantRating }, (_, i) => <Star key={i} className="h-4 w-4 fill-saffron-400 text-saffron-400" />)}<span className="ml-2 text-ink-500">for the food</span></p>
              {o.review.comment && <p className="mt-2 text-ink-600">“{o.review.comment}”</p>}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-6">
            <h2 className="font-bold">Items</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {o.items.map((i) => (
                <li key={i.id}>
                  <div className="flex justify-between gap-3"><span>{i.quantity} × {i.productName}</span><span className="font-semibold">{formatNaira(i.lineTotal)}</span></div>
                  {i.notes && <p className="text-xs text-ink-400">“{i.notes}”</p>}
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-1.5 border-t border-ink-100 pt-4 text-sm">
              <div className="flex justify-between"><span className="text-ink-600">Subtotal</span><span>{formatNaira(o.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-ink-600">Delivery ({o.distanceKm} km)</span><span>{formatNaira(o.deliveryFee)}</span></div>
              <div className="flex justify-between"><span className="text-ink-600">Service fee</span><span>{formatNaira(o.serviceFee)}</span></div>
              {o.discount > 0 && <div className="flex justify-between text-leaf-500"><span>Discount{o.promotion && ` (${o.promotion.code})`}</span><span>−{formatNaira(o.discount)}</span></div>}
              <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-extrabold"><span>Total</span><span>{formatNaira(o.total)}</span></div>
              <p className="pt-1 text-xs text-ink-500">{({ SUCCESS: 'Paid', REFUNDED: 'Refunded', PARTIALLY_REFUNDED: 'Partly refunded', FAILED: 'Payment failed' }[o.paymentStatus] ?? 'Not paid yet')} · {o.paymentMethod === 'CARD' ? 'card' : 'bank transfer'}</p>
            </div>
          </Card>
          <Card className="space-y-2 p-6 text-sm">
            <h2 className="font-bold">Delivery to</h2>
            <p className="text-ink-600">{o.deliveryContactName} · {o.deliveryContactPhone}</p>
            <p className="text-ink-600">{o.deliveryAddress}</p>
            {o.specialInstructions && <p className="text-ink-500">Note: {o.specialInstructions}</p>}
          </Card>
          <div className="flex flex-col gap-2">
            {o.canCancel && <Button variant="outline" onClick={() => setCancelOpen(true)}>Cancel order</Button>}
            {['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status) && <Button variant="soft" loading={reorder.isPending} onClick={() => reorder.mutate(o.id)}><RotateCcw className="h-4 w-4" />Order again</Button>}
            <Link to={`/restaurants/${o.restaurant.slug}`} className="text-center text-sm font-semibold text-brand-600 hover:underline">View restaurant</Link>
            {!['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(o.status) && <ReportProblem order={o} />}
          </div>
        </div>
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel order" size="sm">
        <div className="p-6 pt-10">
          <h2 className="text-xl font-bold">Cancel this order?</h2>
          <p className="mt-2 text-sm text-ink-600">{o.paymentStatus === 'SUCCESS' ? `You’ll be refunded ${formatNaira(o.total)}.` : 'You haven’t been charged for this order.'}</p>
          <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" aria-label="Reason"
            className="mt-4 w-full rounded-xl border border-ink-200 px-4 py-3 text-sm focus:border-brand-400 focus:outline-none" />
          {cancel.error && <Alert className="mt-3">{cancel.error.message}</Alert>}
          <div className="mt-5 flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setCancelOpen(false)}>Keep order</Button>
            <Button variant="danger" className="flex-1" loading={cancel.isPending} onClick={() => cancel.mutate()}>Cancel order</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
