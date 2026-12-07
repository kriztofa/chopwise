import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { Alert, Button, Card, EmptyState, ErrorState, QuantityStepper, Skeleton, SmartImage } from '../components/ui';
import { useState } from 'react';
import { formatNaira } from '../lib/format';

function NotesEditor({ item, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.notes ?? '');
  if (!editing) return <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-brand-600 hover:underline">{item.notes ? `“${item.notes}” · Edit` : 'Add request'}</button>;
  return (
    <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave(value); setEditing(false); }}>
      <input autoFocus maxLength={300} value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. No onions" className="h-9 flex-1 rounded-lg border border-ink-200 px-3 text-sm focus:border-brand-400 focus:outline-none" />
      <Button type="submit" size="sm">Save</Button>
    </form>
  );
}

export default function CartPage() {
  const { cart, query, update, remove, clear } = useCart();
  if (query.isLoading) return <div className="container-page py-10"><Skeleton className="h-64" /></div>;
  if (query.isError) return <div className="container-page py-10"><ErrorState error={query.error} onRetry={query.refetch} /></div>;
  if (!cart?.items.length) return (
    <div className="container-page py-16"><EmptyState icon={ShoppingBag} title="Your cart is empty" message="Find something delicious and add it here." action={<Link to="/"><Button>Browse restaurants</Button></Link>} /></div>
  );

  const r = cart.restaurant;
  const busy = update.isPending || remove.isPending;
  const unavailable = cart.items.filter((i) => !i.available);
  const belowMin = cart.subtotal < r.minOrderAmount;

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Your cart</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-ink-100 p-5">
            <SmartImage src={r.logoUrl || r.coverUrl} alt="" className="h-12 w-12 rounded-xl" />
            <div className="flex-1">
              <Link to={`/restaurants/${r.slug}`} className="font-bold hover:underline">{r.name}</Link>
              <p className="text-sm text-ink-500">{r.area}, {r.city}{!r.isOpenNow && ' · Closed now'}</p>
            </div>
            <Button variant="ghost" size="sm" loading={clear.isPending} onClick={() => clear.mutate()}><Trash2 className="h-4 w-4" />Clear</Button>
          </div>
          <ul className="divide-y divide-ink-100">
            {cart.items.map((i) => (
              <li key={i.id} className="flex gap-4 p-5">
                <SmartImage src={i.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{i.name}</p>
                  <p className="text-sm text-ink-500">{formatNaira(i.unitPrice)} each</p>
                  {i.available ? <NotesEditor item={i} onSave={(notes) => update.mutate({ itemId: i.id, notes })} /> : <p className="text-xs font-semibold text-red-600">Sold out. Remove to continue.</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <p className="font-bold">{formatNaira(i.lineTotal)}</p>
                  <QuantityStepper size="sm" removable value={i.quantity} disabled={busy}
                    onChange={(q) => (q < 1 ? remove.mutate(i.id) : update.mutate({ itemId: i.id, quantity: q }))} />
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-ink-100 p-5"><Link to={`/restaurants/${r.slug}`} className="text-sm font-semibold text-brand-600 hover:underline">+ Add more items</Link></div>
        </Card>

        <div className="space-y-4">
          {(update.error || remove.error) && <Alert>{(update.error || remove.error).message}</Alert>}
          {unavailable.length > 0 && <Alert>Some items are sold out. Remove them to check out.</Alert>}
          {belowMin && <Alert tone="info">{r.name} has a minimum order of {formatNaira(r.minOrderAmount)}. Add {formatNaira(r.minOrderAmount - cart.subtotal)} more.</Alert>}
          {!r.isOpenNow && <Alert tone="info">{r.name} is closed right now. You can check out when it opens.</Alert>}
          <Card className="p-5">
            <div className="flex justify-between text-sm"><span className="text-ink-600">Subtotal ({cart.itemCount} items)</span><span className="font-bold">{formatNaira(cart.subtotal)}</span></div>
            <p className="mt-2 text-xs text-ink-500">Delivery and service fees are calculated at checkout from your address.</p>
            {unavailable.length > 0 || belowMin
              ? <Button size="lg" className="mt-5 w-full" disabled>Go to checkout</Button>
              : <Link to="/checkout"><Button size="lg" className="mt-5 w-full">Go to checkout</Button></Link>}
          </Card>
        </div>
      </div>
    </div>
  );
}
