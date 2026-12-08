import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useForm } from '../../hooks/useForm';
import { Alert, Badge, Button, ErrorState, Input, Modal, Select, Skeleton } from '../../components/ui';
import { formatNaira, toKobo } from '../../lib/format';
import { Chips, PageHead, fmtDate, useAdminAction } from './shared';
import { useQueryClient } from '@tanstack/react-query';

const describe = (p) => (p.discountType === 'FREE_DELIVERY' ? 'Free delivery' : p.discountType === 'FIXED' ? `${formatNaira(p.value)} off` : `${p.value / 100}% off${p.maxDiscount ? ` (max ${formatNaira(p.maxDiscount)})` : ''}`);
const live = (p) => p.isActive && new Date(p.startsAt) <= new Date() && new Date(p.endsAt) >= new Date();
const toLocal = (d) => new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function PromoForm({ onDone }) {
  const qc = useQueryClient();
  const f = useForm({ code: '', description: '', discountType: 'PERCENTAGE', value: '10', maxDiscount: '', minOrderAmount: '0', usageLimit: '', perUserLimit: '1', startsAt: toLocal(Date.now()), endsAt: toLocal(Date.now() + 30 * 86400000) });
  const t = f.values.discountType;
  const save = f.submit(async (v) => {
    const body = {
      code: v.code, description: v.description || null, discountType: t,
      value: t === 'PERCENTAGE' ? Math.round(Number(v.value) * 100) : t === 'FIXED' ? toKobo(v.value) : 0,
      maxDiscount: t === 'PERCENTAGE' && v.maxDiscount ? toKobo(v.maxDiscount) : null,
      minOrderAmount: toKobo(v.minOrderAmount || 0), usageLimit: v.usageLimit ? Number(v.usageLimit) : null, perUserLimit: Number(v.perUserLimit || 1),
      startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(),
    };
    try { await api.post('/admin/promotions', body); } catch (e) { throw toApiError(e); }
    qc.invalidateQueries({ queryKey: ['admin'] });
    onDone();
  });
  return (
    <form onSubmit={save} className="space-y-4 p-6" noValidate>
      <h2 className="pr-10 text-xl font-bold">New promo code</h2>
      {f.error && <Alert>{f.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Code" {...f.bind('code')} onChange={(e) => f.set('code', e.target.value.toUpperCase())} placeholder="WEEKEND20" />
        <Select label="Type" {...f.bind('discountType')}><option value="PERCENTAGE">Percentage off food</option><option value="FIXED">Fixed amount off</option><option value="FREE_DELIVERY">Free delivery</option></Select>
      </div>
      <Input label="Description (shown to customers)" {...f.bind('description')} />
      {t !== 'FREE_DELIVERY' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t === 'PERCENTAGE' ? 'Percent off' : 'Amount off (₦)'} type="number" min="0" {...f.bind('value')} />
          {t === 'PERCENTAGE' && <Input label="Maximum discount (₦)" type="number" min="0" {...f.bind('maxDiscount')} hint="Leave empty for no cap" />}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Minimum order (₦)" type="number" min="0" {...f.bind('minOrderAmount')} />
        <Input label="Total uses" type="number" min="1" {...f.bind('usageLimit')} hint="Empty = unlimited" />
        <Input label="Uses per customer" type="number" min="1" {...f.bind('perUserLimit')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Starts" type="datetime-local" {...f.bind('startsAt')} />
        <Input label="Ends" type="datetime-local" {...f.bind('endsAt')} />
      </div>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onDone}>Cancel</Button><Button type="submit" loading={f.submitting}>Create code</Button></div>
    </form>
  );
}

export default function AdminPromotionsPage() {
  const [state, setState] = useState('active');
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['admin', 'promotions', state], queryFn: async () => (await api.get('/admin/promotions', { params: { state } })).data.data });
  const toggle = useAdminAction((p) => api.patch(`/admin/promotions/${p.id}`, { isActive: !p.isActive }), { success: (r) => (r.data.data.isActive ? 'Code switched on' : 'Code switched off') });
  return (
    <div>
      <PageHead title="Promotions" description="Promo codes customers enter at checkout. Usage limits are enforced when orders are placed.">
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New code</Button>
      </PageHead>
      <div className="mb-4"><Chips label="Show" value={state} onChange={setState} options={[['active', 'Live now'], ['inactive', 'Off or expired'], ['all', 'All']]} /></div>
      {q.isLoading ? <Skeleton className="h-64" /> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {q.data.map((p) => (
            <div key={p.id} className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-mono text-lg font-bold">{p.code}</p><p className="text-sm text-ink-600">{describe(p)}{p.minOrderAmount > 0 && ` on orders over ${formatNaira(p.minOrderAmount)}`}</p></div>
                <Badge tone={live(p) ? 'success' : 'neutral'}>{live(p) ? 'Live' : !p.isActive ? 'Off' : new Date(p.endsAt) < new Date() ? 'Expired' : 'Scheduled'}</Badge>
              </div>
              {p.description && <p className="mt-2 text-sm text-ink-500">{p.description}</p>}
              <p className="mt-3 text-xs text-ink-500">{fmtDate(p.startsAt)} → {fmtDate(p.endsAt)} · used {p.usedCount}{p.usageLimit ? ` of ${p.usageLimit}` : ''} · {p.perUserLimit} per customer{p.restaurant ? ` · ${p.restaurant.name} only` : ''}</p>
              <Button size="sm" variant="outline" className="mt-4" loading={toggle.isPending && toggle.variables?.id === p.id} onClick={() => toggle.mutate(p)}>{p.isActive ? 'Switch off' : 'Switch on'}</Button>
            </div>
          ))}
          {!q.data.length && <p className="text-sm text-ink-500">No codes here.</p>}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New promo code" size="lg">{open && <PromoForm onDone={() => setOpen(false)} />}</Modal>
    </div>
  );
}
