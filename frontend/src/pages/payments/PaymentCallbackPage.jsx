import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { Button, Card, ErrorState, Spinner } from '../../components/ui';
import { formatNaira } from '../../lib/format';
import { startPayment } from '../../features/payments/startPayment';

/**
 * Where the payment page sends the customer back. Shows what *our server*
 * found when it verified the payment with the provider, not what the URL says.
 */
export default function PaymentCallbackPage() {
  const [params] = useSearchParams();
  const reference = params.get('reference') || params.get('trxref');
  const qc = useQueryClient();
  const [state, setState] = useState({ loading: true });
  const [retrying, setRetrying] = useState(false);
  const tries = useRef(0);

  useEffect(() => {
    if (!reference) { setState({ error: { message: 'This link is missing its payment reference.' } }); return undefined; }
    let timer;
    let alive = true;
    const check = async () => {
      try {
        const data = (await api.get(`/payments/verify/${encodeURIComponent(reference)}`)).data.data;
        if (!alive) return;
        // Bank transfers can take a moment to confirm: check again a few times.
        if (data.payment.status === 'PENDING' && tries.current < 6) { tries.current += 1; timer = setTimeout(check, 4000); }
        setState({ data });
        qc.invalidateQueries({ queryKey: ['orders'] });
        qc.invalidateQueries({ queryKey: ['order', data.order.id] });
      } catch (e) { if (alive) setState({ error: toApiError(e) }); }
    };
    check();
    return () => { alive = false; clearTimeout(timer); };
  }, [reference, qc]);

  if (state.loading) return <div className="container-page py-20"><Spinner label="Confirming your payment" /></div>;
  if (state.error) return <div className="container-page py-16"><ErrorState title="We couldn’t check this payment" error={state.error} /></div>;

  const { payment, order } = state.data;
  const paid = ['SUCCESS', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(payment.status);
  const pending = payment.status === 'PENDING';
  const retry = async () => { setRetrying(true); try { await startPayment(order.id); } catch { setRetrying(false); } };

  return (
    <div className="container-page grid place-items-center py-16">
      <Card className="w-full max-w-md p-8 text-center">
        {paid ? <CheckCircle2 className="mx-auto h-14 w-14 text-leaf-500" /> : pending ? <Clock className="mx-auto h-14 w-14 text-amber-600" /> : <XCircle className="mx-auto h-14 w-14 text-red-600" />}
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
          {paid ? 'Payment confirmed' : pending ? 'Waiting for confirmation' : 'Payment not completed'}
        </h1>
        <p className="mt-2 text-ink-600">
          {paid && order.status === 'CANCELLED' ? `Your order had already been cancelled, so ${formatNaira(payment.amount)} is being refunded.`
            : paid ? `We’ve received ${formatNaira(payment.amount)} for order ${order.code}. The restaurant will confirm it shortly.`
            : pending ? 'Your bank hasn’t confirmed the payment yet. This page keeps checking, and your order updates by itself once it does.'
            : payment.gatewayResponse ? `${payment.gatewayResponse}. You haven’t been charged.` : 'You haven’t been charged.'}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {!paid && !pending && ['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(order.status) && <Button loading={retrying} onClick={retry}>Try again · {formatNaira(order.total)}</Button>}
          <Link to={`/orders/${order.id}`}><Button variant={paid ? 'primary' : 'outline'} className="w-full">{paid ? 'Track your order' : 'View order'}</Button></Link>
        </div>
      </Card>
    </div>
  );
}
