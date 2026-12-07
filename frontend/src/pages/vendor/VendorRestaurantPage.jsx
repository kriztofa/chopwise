import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Clock, Pause, Play } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useVendorRestaurant } from '../../hooks/useVendor';
import { useForm } from '../../hooks/useForm';
import { useToast } from '../../context/ToastContext';
import LocationFields from '../../features/auth/LocationFields';
import { Alert, Badge, Button, Input, SmartImage } from '../../components/ui';
import { cn } from '../../lib/format';
import { uploadImage } from './VendorMenuPage';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Section({ title, description, children }) {
  return (
    <section className="grid gap-6 border-b border-ink-100 py-8 last:border-0 lg:grid-cols-[260px_1fr]">
      <div><h2 className="font-bold">{title}</h2>{description && <p className="mt-1 text-sm text-ink-500">{description}</p>}</div>
      <div>{children}</div>
    </section>
  );
}

function OrdersSwitch({ r }) {
  const qc = useQueryClient();
  const toast = useToast();
  const m = useMutation({
    mutationFn: () => api.patch('/vendor/restaurant', { isAcceptingOrders: !r.isAcceptingOrders }),
    onSuccess: ({ data }) => { qc.setQueryData(['vendor', 'restaurant'], data.data); toast({ tone: 'success', title: data.data.isAcceptingOrders ? 'Orders are on' : 'Orders paused' }); },
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t update', message: toApiError(e).message }),
  });
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
      <div>
        <p className="font-semibold">{r.isAcceptingOrders ? 'Taking orders' : 'Orders paused'}</p>
        <p className="text-sm text-ink-500">{r.isAcceptingOrders ? 'Pause when the kitchen is overwhelmed. Customers can still browse your menu.' : 'Customers can browse, but checkout is blocked until you turn orders back on.'}</p>
      </div>
      <Button variant={r.isAcceptingOrders ? 'outline' : 'primary'} loading={m.isPending} onClick={() => m.mutate()}>
        {r.isAcceptingOrders ? <><Pause className="h-4 w-4" />Pause orders</> : <><Play className="h-4 w-4" />Resume orders</>}
      </Button>
    </div>
  );
}

function ImageUpload({ kind, src, label, className }) {
  const qc = useQueryClient();
  const toast = useToast();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast({ tone: 'error', title: 'That picture is too large', message: 'Use an image under 3 MB.' }); return; }
    setBusy(true);
    try { qc.setQueryData(['vendor', 'restaurant'], await uploadImage(file, `/vendor/restaurant/images/${kind}`)); toast({ tone: 'success', title: `${label} updated` }); }
    catch (err) { toast({ tone: 'error', title: 'Upload failed', message: err.message }); }
    finally { setBusy(false); }
  };
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <SmartImage src={src} alt={label} className="h-full w-full" />
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
      <Button size="sm" variant="outline" loading={busy} onClick={() => ref.current?.click()} className="absolute bottom-2 right-2 bg-white/95">
        <Camera className="h-4 w-4" />{src ? 'Change' : 'Upload'} {label.toLowerCase()}
      </Button>
    </div>
  );
}

function ProfileForm({ r }) {
  const qc = useQueryClient();
  const toast = useToast();
  const f = useForm({
    name: r.name, description: r.description ?? '', phone: r.phone ?? '', email: r.email ?? '',
    street: r.street, area: r.area, city: r.city, state: r.state, latitude: r.latitude, longitude: r.longitude,
    cuisineTags: (r.cuisineTags ?? []).join(', '), avgPrepMinutes: String(r.avgPrepMinutes ?? 20), minOrderAmount: String((r.minOrderAmount ?? 0) / 100),
  });
  const save = f.submit(async (v) => {
    const body = {
      ...v, description: v.description || null, email: v.email || null,
      cuisineTags: v.cuisineTags.split(',').map((t) => t.trim()).filter(Boolean),
      avgPrepMinutes: Number(v.avgPrepMinutes), minOrderAmount: Math.round(Number(v.minOrderAmount || 0) * 100),
    };
    try { qc.setQueryData(['vendor', 'restaurant'], (await api.patch('/vendor/restaurant', body)).data.data); }
    catch (e) { throw toApiError(e); }
    toast({ tone: 'success', title: 'Restaurant details saved' });
  });
  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      {f.error && <Alert>{f.error}</Alert>}
      <Input label="Restaurant name" {...f.bind('name')} />
      <div>
        <label htmlFor="r-desc" className="mb-1.5 block text-sm font-medium text-ink-700">About</label>
        <textarea id="r-desc" rows={3} maxLength={1000} {...f.bind('description')} placeholder="What you’re known for"
          className="w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Phone" type="tel" {...f.bind('phone')} hint="Riders call this for pickups" />
        <Input label="Email" type="email" {...f.bind('email')} />
      </div>
      <LocationFields form={f} />
      <Input label="Cuisines" {...f.bind('cuisineTags')} hint="Comma separated, up to 8, e.g. Nigerian, Grills, Rice" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Average prep time (minutes)" type="number" min="5" max="180" {...f.bind('avgPrepMinutes')} />
        <Input label="Minimum order (₦)" type="number" min="0" step="0.01" {...f.bind('minOrderAmount')} hint="0 for no minimum" />
      </div>
      <div className="flex justify-end"><Button type="submit" loading={f.submitting}>Save details</Button></div>
    </form>
  );
}

function HoursForm({ r }) {
  const qc = useQueryClient();
  const toast = useToast();
  const initial = DAYS.map((_, d) => {
    const h = r.openingHours.find((x) => x.dayOfWeek === d);
    return { dayOfWeek: d, opensAt: h?.opensAt ?? '09:00', closesAt: h?.closesAt ?? '21:00', isClosed: h ? h.isClosed : true };
  });
  const [hours, setHours] = useState(initial);
  const [error, setError] = useState(null);
  const set = (d, k, v) => setHours((hs) => hs.map((h) => (h.dayOfWeek === d ? { ...h, [k]: v } : h)));
  const copyToAll = (d) => { const src = hours[d]; setHours((hs) => hs.map((h) => ({ ...h, opensAt: src.opensAt, closesAt: src.closesAt, isClosed: src.isClosed }))); };
  const m = useMutation({
    mutationFn: () => api.put('/vendor/restaurant/hours', { hours }),
    onSuccess: ({ data }) => { setError(null); qc.setQueryData(['vendor', 'restaurant'], data.data); toast({ tone: 'success', title: 'Opening hours saved' }); },
    onError: (e) => setError(toApiError(e).message),
  });
  // Show Monday first, as people read a week.
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <div className="divide-y divide-ink-100 rounded-[var(--radius-card)] border border-ink-100 bg-white">
        {order.map((d) => {
          const h = hours[d];
          const overnight = !h.isClosed && h.closesAt <= h.opensAt && !(h.opensAt === '00:00' && h.closesAt === '00:00');
          return (
            <div key={d} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="w-24 font-medium">{DAYS[d]}</span>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!h.isClosed} onChange={(e) => set(d, 'isClosed', !e.target.checked)} className="h-4 w-4 accent-brand-500" />
                Open
              </label>
              {h.isClosed ? <span className="text-sm text-ink-400">Closed all day</span> : (<>
                <input type="time" value={h.opensAt} onChange={(e) => set(d, 'opensAt', e.target.value)} aria-label={`${DAYS[d]} opens`} className="h-9 rounded-lg border border-ink-200 px-2 text-sm" />
                <span className="text-ink-400">to</span>
                <input type="time" value={h.closesAt} onChange={(e) => set(d, 'closesAt', e.target.value)} aria-label={`${DAYS[d]} closes`} className="h-9 rounded-lg border border-ink-200 px-2 text-sm" />
                {h.opensAt === '00:00' && h.closesAt === '00:00' ? <Badge tone="success">24 hours</Badge> : overnight && <Badge tone="brand">Closes next day</Badge>}
              </>)}
              <button type="button" onClick={() => copyToAll(d)} className="ml-auto text-sm text-brand-600 hover:underline">Copy to all</button>
            </div>
          );
        })}
      </div>
      <p className="flex items-center gap-1.5 text-sm text-ink-500"><Clock className="h-4 w-4" />Times are Lagos time. Set 00:00 to 00:00 for open 24 hours.</p>
      <div className="flex justify-end"><Button loading={m.isPending} onClick={() => m.mutate()}>Save hours</Button></div>
    </div>
  );
}

export default function VendorRestaurantPage() {
  const { data: r } = useVendorRestaurant();
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Restaurant</h1>
      <p className="text-ink-500">How customers see you, and when you’re open.</p>
      <div className="mt-6"><OrdersSwitch r={r} /></div>
      <Section title="Photos" description="A wide cover photo and a square logo. JPG, PNG or WebP, up to 3 MB.">
        <div className="relative">
          <ImageUpload kind="cover" src={r.coverUrl} label="Cover" className="aspect-[3/1] rounded-[var(--radius-card)] bg-ink-100" />
          <ImageUpload kind="logo" src={r.logoUrl} label="Logo" className="-mt-12 ml-4 h-28 w-28 rounded-2xl border-4 border-white bg-ink-100 shadow sm:h-32 sm:w-32 [&_button]:bottom-1 [&_button]:right-1 [&_button]:h-8 [&_button]:px-2 [&_button]:text-xs" />
        </div>
      </Section>
      <Section title="Details" description="Your name, address and the basics customers see before they order.">
        <ProfileForm r={r} />
      </Section>
      <Section title="Opening hours" description="Customers can only order while you’re open and taking orders.">
        <HoursForm r={r} />
      </Section>
    </div>
  );
}
