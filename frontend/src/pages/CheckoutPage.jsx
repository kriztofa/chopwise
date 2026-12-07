import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CreditCard, MapPin, Plus, Tag } from 'lucide-react';
import { startPayment } from '../features/payments/startPayment';
import { api } from '../lib/api';
import { Alert, Button, Card, EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui';
import { AddressForm } from './account/AddressesSection';
import { cn, formatNaira } from '../lib/format';

const PAY = [
  ['CARD', 'Card', 'Visa, Mastercard, Verve', CreditCard],
  ['BANK_TRANSFER', 'Bank transfer', 'Pay from your bank app', Building2],
];

function Row({ label, value, strong, accent }) {
  return <div className={cn('flex justify-between', strong ? 'text-base font-extrabold' : 'text-sm')}><span className={strong ? '' : 'text-ink-600'}>{label}</span><span className={cn(accent && 'text-leaf-500', !strong && 'font-semibold')}>{value}</span></div>;
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: async () => (await api.get('/me/addresses')).data.data });
  const [addressId, setAddressId] = useState(null);
  const [addingAddress, setAddingAddress] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CARD');
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (!addressId && addresses.data?.length) setAddressId(addresses.data.find((a) => a.isDefault)?.id ?? addresses.data[0].id);
  }, [addresses.data, addressId]);

  const quote = useQuery({
    queryKey: ['quote', addressId, promoCode],
    queryFn: async () => (await api.post('/cart/quote', { ...(addressId ? { addressId } : {}), ...(promoCode ? { promoCode } : {}) })).data.data,
    enabled: addresses.isSuccess,
  });

  const place = useMutation({
    mutationFn: async () => (await api.post('/orders', { addressId, paymentMethod, ...(promoCode && quote.data?.promo?.valid ? { promoCode } : {}), ...(instructions.trim() ? { specialInstructions: instructions.trim() } : {}) })).data.data,
    onSuccess: async (order) => {
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      // Straight on to payment. If the payment page can't be opened, the order page offers "Pay" again.
      try { await startPayment(order.id); } catch { navigate(`/orders/${order.id}?placed=1`, { replace: true }); }
    },
    onError: () => quote.refetch(),
  });

  if (place.isSuccess) return <Spinner label="Opening secure payment" />;
  if (addresses.isLoading || quote.isLoading) return <div className="container-page grid gap-6 py-10 lg:grid-cols-[1fr_380px]"><Skeleton className="h-96" /><Skeleton className="h-72" /></div>;
  if (addresses.isError || quote.isError) return <div className="container-page py-10"><ErrorState error={addresses.error || quote.error} onRetry={() => { addresses.refetch(); quote.refetch(); }} /></div>;

  const q = quote.data;
  if (!q.cart.items.length) return <div className="container-page py-16"><EmptyState title="Nothing to check out" message="Your cart is empty." action={<Link to="/"><Button>Browse restaurants</Button></Link>} /></div>;
  const p = q.pricing;

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Checkout</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold"><MapPin className="h-5 w-5 text-brand-500" />Delivery address</h2>
            <div className="mt-4 space-y-2" role="radiogroup" aria-label="Delivery address">
              {addresses.data.map((a) => (
                <label key={a.id} className={cn('flex cursor-pointer items-start gap-3 rounded-xl p-4 ring-1 transition', addressId === a.id ? 'bg-brand-50/50 ring-brand-400' : 'ring-ink-200 hover:ring-ink-300')}>
                  <input type="radio" name="address" className="mt-1 accent-brand-500" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                  <span><span className="block font-semibold">{a.label}</span><span className="text-sm text-ink-600">{a.street}, {a.area}, {a.city}</span></span>
                </label>
              ))}
            </div>
            {addingAddress ? (
              <div className="mt-4"><AddressForm onCancel={() => setAddingAddress(false)} onDone={async () => { setAddingAddress(false); const r = await addresses.refetch(); setAddressId(r.data?.at(-1)?.id ?? null); }} /></div>
            ) : (
              <Button variant="ghost" size="sm" className="mt-3" onClick={() => setAddingAddress(true)}><Plus className="h-4 w-4" />Add a new address</Button>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-bold">Payment method</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {PAY.map(([value, label, hint, Icon]) => (
                <label key={value} className={cn('flex cursor-pointer items-center gap-3 rounded-xl p-4 ring-1 transition', paymentMethod === value ? 'bg-brand-50/50 ring-brand-400' : 'ring-ink-200 hover:ring-ink-300')}>
                  <input type="radio" name="pay" className="accent-brand-500" checked={paymentMethod === value} onChange={() => setPaymentMethod(value)} />
                  <Icon className="h-5 w-5 text-ink-500" aria-hidden />
                  <span><span className="block font-semibold">{label}</span><span className="text-xs text-ink-500">{hint}</span></span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-500">You’ll pay securely through Paystack right after placing the order. Your order is only sent to the restaurant once the payment is confirmed.</p>
          </Card>

          <Card className="p-6">
            <label htmlFor="instr" className="text-lg font-bold">Note for the restaurant</label>
            <textarea id="instr" rows={3} maxLength={500} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Allergies, cutlery, anything else the kitchen should know"
              className="mt-3 w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6">
            <h2 className="font-bold">{q.cart.restaurant.name}</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {q.cart.items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span className="text-ink-600">{i.quantity} × {i.name}</span><span>{formatNaira(i.lineTotal)}</span></li>)}
            </ul>

            <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); setPromoCode(promoInput.trim()); }}>
              <label className="relative flex-1">
                <span className="sr-only">Promo code</span>
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} placeholder="Promo code" className="h-11 w-full rounded-xl border border-ink-200 pl-9 pr-3 text-sm uppercase focus:border-brand-400 focus:outline-none" />
              </label>
              {promoCode ? <Button variant="ghost" onClick={() => { setPromoCode(''); setPromoInput(''); }}>Remove</Button> : <Button variant="outline" type="submit" disabled={!promoInput.trim()}>Apply</Button>}
            </form>
            {q.promo && <p className={cn('mt-2 text-sm', q.promo.valid ? 'text-leaf-500' : 'text-red-600')}>{q.promo.valid ? `✓ ${q.promo.code}: ${q.promo.message}` : q.promo.message}</p>}

            {p && (
              <div className="mt-5 space-y-2 border-t border-ink-100 pt-4">
                <Row label="Subtotal" value={formatNaira(p.subtotal)} />
                <Row label={`Delivery (${p.distanceKm} km)`} value={formatNaira(p.deliveryFee)} />
                <Row label="Service fee" value={formatNaira(p.serviceFee)} />
                {p.discount > 0 && <Row label="Discount" value={`−${formatNaira(p.discount)}`} accent />}
                <div className="border-t border-ink-100 pt-3"><Row label="Total" value={formatNaira(p.total)} strong /></div>
                <p className="text-xs text-ink-500">Estimated delivery in about {p.etaMinutes} minutes.</p>
              </div>
            )}
          </Card>
          {q.issues.map((i) => <Alert key={i.code}>{i.message}</Alert>)}
          {place.error && <Alert>{place.error.message}</Alert>}
          <Button size="lg" className="w-full" disabled={!q.canCheckout || quote.isFetching} loading={place.isPending} onClick={() => place.mutate()}>
            {p ? `Place order and pay · ${formatNaira(p.total)}` : 'Place order'}
          </Button>
        </div>
      </div>
    </div>
  );
}
