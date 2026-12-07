import { useState } from 'react';
import { CreditCard, Landmark } from 'lucide-react';
import { Alert, Button, Card } from '../../components/ui';
import { formatNaira } from '../../lib/format';
import { startPayment } from './startPayment';

/** Shown on an unpaid order: pay (or retry) and the 30-minute window. */
export default function PayNowCard({ order }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const failed = order.status === 'PAYMENT_FAILED';
  const deadline = new Date(new Date(order.placedAt).getTime() + 30 * 60_000);
  const pay = async () => {
    setBusy(true); setError(null);
    try { await startPayment(order.id); } catch (e) { setError(e.message); setBusy(false); }
  };
  const Icon = order.paymentMethod === 'BANK_TRANSFER' ? Landmark : CreditCard;
  return (
    <Card className="border-saffron-300 p-6">
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-saffron-100 text-amber-800"><Icon className="h-5 w-5" /></div>
        <div className="flex-1">
          <h2 className="text-lg font-bold">{failed ? 'Your payment didn’t go through' : 'Complete your payment'}</h2>
          <p className="mt-1 text-sm text-ink-600">
            {failed ? 'Nothing was charged. Try again, or use another card or bank.' : `${order.restaurantName} starts cooking once payment is confirmed.`}{' '}
            Unpaid orders are cancelled at {deadline.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}.
          </p>
          {error && <Alert className="mt-3">{error}</Alert>}
          <Button className="mt-4" loading={busy} onClick={pay}>{failed ? 'Try again' : 'Pay'} {formatNaira(order.total)}</Button>
        </div>
      </div>
    </Card>
  );
}
