import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Modal, QuantityStepper, SmartImage } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCart } from '../../hooks/useCart';
import { formatNaira } from '../../lib/format';

/** Product details with quantity and notes; handles sign-in and the one-restaurant cart rule. */
export default function ProductModal({ product, restaurant, onClose }) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [conflict, setConflict] = useState(null);
  const { status, user } = useAuth();
  const { add } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  if (!product) return null;
  const blocked = !product.isAvailable || !restaurant.canOrder;

  const submit = async (replaceCart = false) => {
    if (status !== 'authenticated') {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    if (user.role !== 'CUSTOMER') {
      toast({ tone: 'error', title: 'Customer accounts only', message: 'Sign in with a customer account to order food.' });
      return;
    }
    try {
      await add.mutateAsync({ productId: product.id, quantity: qty, notes: notes || undefined, replaceCart });
      toast({ tone: 'success', title: 'Added to cart', message: `${qty} × ${product.name}` });
      onClose();
    } catch (e) {
      if (e.code === 'CART_RESTAURANT_MISMATCH') setConflict(e.details?.[0]?.message || 'another restaurant');
      else toast({ tone: 'error', title: 'Couldn’t add item', message: e.message });
    }
  };

  return (
    <Modal open={!!product} onClose={onClose} title={product.name}>
      {conflict ? (
        <div className="p-6 pt-12 text-center">
          <h2 className="text-xl font-bold">Start a new cart?</h2>
          <p className="mt-2 text-sm text-ink-600">Your cart has items from <strong>{conflict}</strong>. You can only order from one restaurant at a time. Adding this will clear your current cart.</p>
          <div className="mt-6 flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setConflict(null)}>Keep current cart</Button>
            <Button className="flex-1" loading={add.isPending} onClick={() => submit(true)}>Start new cart</Button>
          </div>
        </div>
      ) : (
        <>
          <SmartImage src={product.imageUrl} alt={product.name} className="aspect-[16/9] sm:rounded-t-3xl" />
          <div className="p-6">
            <h2 className="text-2xl font-extrabold tracking-tight">{product.name}</h2>
            <p className="mt-1 text-lg font-bold text-brand-600">{formatNaira(product.price)}</p>
            {product.description && <p className="mt-3 text-ink-600">{product.description}</p>}
            {!blocked && (
              <div className="mt-5">
                <label htmlFor="item-notes" className="mb-1.5 block text-sm font-medium text-ink-700">Special requests <span className="text-ink-400">(optional)</span></label>
                <textarea id="item-notes" rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. No onions, extra pepper"
                  className="w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
              </div>
            )}
            <div className="mt-6 flex items-center gap-3">
              {!blocked && <QuantityStepper value={qty} onChange={setQty} />}
              <Button size="lg" className="flex-1" disabled={blocked} loading={add.isPending} onClick={() => submit(false)}>
                {!product.isAvailable ? 'Sold out' : !restaurant.canOrder ? (restaurant.isOpenNow ? 'Not taking orders' : 'Closed now') : `Add · ${formatNaira(product.price * qty)}`}
              </Button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
