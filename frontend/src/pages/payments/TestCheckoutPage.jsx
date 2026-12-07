import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Lock } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { Alert, Button, Card, ErrorState, Spinner } from '../../components/ui';
import { formatNaira } from '../../lib/format';

/**
 * Development-only payment page (PAYMENT_MODE=test). Stands in for Paystack's
 * hosted checkout: you choose the outcome, then return to the normal callback
 * page, where the server verifies the result exactly as it does for Paystack.
 */
export default function TestCheckoutPage() {
  const { reference } = useParams();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const q = useQuery({ queryKey: ['test-charge', reference], queryFn: async () => (await api.get(`/payments/test/${encodeURIComponent(reference)}`)).data.data, retry: false });

  const finish = async (outcome) => {
    setBusy(outcome); setError(null);
    try {
      await api.post(`/payments/test/${encodeURIComponent(reference)}/complete`, { outcome });
      navigate(`/checkout/callback?reference=${encodeURIComponent(reference)}`, { replace: true });
    } catch (e) { setError(toApiError(e).message); setBusy(null); }
  };

  if (q.isLoading) return <div className="container-page py-20"><Spinner label="Opening test checkout" /></div>;
  if (q.isError) return <div className="container-page py-16"><ErrorState title="Test payment not found" error={toApiError(q.error)} /></div>;
  const c = q.data;
  const done = c.status !== 'pending';

  return (
    <div className="container-page grid place-items-center py-12">
      <Card className="w-full max-w-md overflow-hidden">
        <div className="flex items-center gap-2 bg-saffron-100 px-6 py-3 text-sm font-semibold text-amber-900">
          <FlaskConical className="h-4 w-4" />Test mode: no real money moves
        </div>
        <div className="p-8">
          <p className="text-sm text-ink-500">Paying Chopwise for {c.order.restaurantName}</p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums">{formatNaira(c.amount)}</p>
          <p className="mt-1 text-sm text-ink-500">Order {c.order.code} · {c.method === 'BANK_TRANSFER' ? 'Bank transfer' : 'Card'}</p>
          <p className="mt-6 text-sm text-ink-600">
            This page stands in for Paystack while the app runs with <code className="rounded bg-ink-100 px-1">PAYMENT_MODE=test</code>. Pick an outcome. The server then verifies it the same way it verifies a real payment.
          </p>
          {error && <Alert className="mt-4">{error}</Alert>}
          {done ? <Alert tone="info" className="mt-6">This test payment is already {c.status}.</Alert> : (
            <div className="mt-6 space-y-2">
              <Button className="w-full" loading={busy === 'success'} disabled={!!busy} onClick={() => finish('success')}><Lock className="h-4 w-4" />Approve payment</Button>
              <Button variant="outline" className="w-full" loading={busy === 'failed'} disabled={!!busy} onClick={() => finish('failed')}>Decline (insufficient funds)</Button>
              <Button variant="ghost" className="w-full" loading={busy === 'abandoned'} disabled={!!busy} onClick={() => finish('abandoned')}>Close without paying</Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
