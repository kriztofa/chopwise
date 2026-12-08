import { useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Alert, Button, Modal } from '../../components/ui';

const TOPICS = ['Missing or wrong item', 'Food quality', 'Late delivery', 'Rider behaviour', 'Payment or refund', 'Something else'];

/** "Report a problem" on an order: goes to the admin complaints queue. */
export default function ReportProblem({ order }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.post('/complaints', { orderId: order.id, subject: `${subject} · ${order.code}`, description });
      setOpen(false); setSubject(''); setDescription('');
      toast({ tone: 'success', title: 'Thanks, we’ve got your report', message: 'Our support team will reply in your notifications.' });
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr.fieldErrors?.['body.description'] || apiErr.message);
    } finally { setBusy(false); }
  };
  return (<>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink-900"><LifeBuoy className="h-4 w-4" />Report a problem</button>
    <Modal open={open} onClose={() => setOpen(false)} title="Report a problem">
      <form onSubmit={send} className="p-6">
        <h2 className="pr-10 text-xl font-bold">What went wrong?</h2>
        {error && <Alert className="mt-3">{error}</Alert>}
        <div className="mt-4 flex flex-wrap gap-2">
          {TOPICS.map((t) => <button key={t} type="button" onClick={() => setSubject(t)} className={`rounded-full border px-3 py-1.5 text-sm ${subject === t ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ink-200'}`}>{t}</button>)}
        </div>
        <label htmlFor="desc" className="mt-4 block text-sm font-medium text-ink-700">Tell us more</label>
        <textarea id="desc" rows={4} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened, and what would put it right?" className="mt-1.5 w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        <Button type="submit" size="lg" className="mt-4 w-full" disabled={!subject || description.trim().length < 10} loading={busy}>Send report</Button>
      </form>
    </Modal>
  </>);
}
