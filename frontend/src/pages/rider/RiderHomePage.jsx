import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bike, Clock, FlaskConical, MapPin, Navigation, Phone, Power, Store, Wallet } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useLocationReporting, useRiderMe } from '../../hooks/useRider';
import { useLocations } from '../../hooks/useLocations';
import { useToast } from '../../context/ToastContext';
import DeliveryMap from '../../components/map/DeliveryMap';
import StatTile from '../../components/charts/StatTile';
import { Alert, Badge, Button, Card, EmptyState, Input, Modal } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';

const getPosition = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) { reject(new Error('This browser can’t share your location.')); return; }
  navigator.geolocation.getCurrentPosition(
    (p) => resolve({ latitude: Number(p.coords.latitude.toFixed(6)), longitude: Number(p.coords.longitude.toFixed(6)) }),
    (e) => reject(new Error(e.code === 1 ? 'Location permission was denied. Allow location for this site to go online.' : 'Couldn’t get your location. Try again outdoors or check your GPS.')),
    { enableHighAccuracy: true, timeout: 15000 },
  );
});

const useRefreshRider = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['rider'] });
};

/**
 * Development-only: pick a test position (an area centre, or a step toward the
 * next stop) when the browser's GPS isn't near the test restaurants. Clearly
 * labelled, sent through the same location endpoint, and absent from production builds.
 */
function TestLocation({ me, onDone }) {
  const { data: cities = [] } = useLocations();
  const toast = useToast();
  const refresh = useRefreshRider();
  const [area, setArea] = useState('');
  const all = cities.flatMap((c) => c.areas.map((a) => ({ ...a, label: `${a.name}, ${c.city}` })));
  const send = async (coords, goOnline) => {
    try {
      if (goOnline) await api.put('/rider/me/online', { isOnline: true, ...coords });
      else await api.post('/rider/me/location', coords);
      refresh(); onDone?.(coords);
    } catch (e) { toast({ tone: 'error', title: 'Couldn’t set test location', message: toApiError(e).message }); }
  };
  const a = me.activeDelivery;
  const target = a && (a.status === 'ASSIGNED' ? { lat: a.pickupLat, lng: a.pickupLng, name: 'restaurant' } : { lat: a.dropoffLat, lng: a.dropoffLng, name: 'customer' });
  const step = () => {
    const from = { lat: me.currentLat ?? target.lat, lng: me.currentLng ?? target.lng };
    const f = 0.35;
    send({ latitude: Number((from.lat + (target.lat - from.lat) * f).toFixed(6)), longitude: Number((from.lng + (target.lng - from.lng) * f).toFixed(6)) });
  };
  return (
    <div className="rounded-xl border border-dashed border-saffron-300 bg-saffron-100/40 p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900"><FlaskConical className="h-4 w-4" />Test location (development only)</p>
      <p className="mt-1 text-xs text-amber-900/80">Use this when your computer’s location isn’t near the test restaurants. Production builds use real GPS only.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Test area" className="h-9 min-w-0 flex-1 rounded-lg border border-ink-200 bg-white px-2 text-sm">
          <option value="">Choose an area…</option>
          {all.map((x) => <option key={x.label} value={x.label}>{x.label}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={!area} onClick={() => { const x = all.find((y) => y.label === area); send({ latitude: x.latitude, longitude: x.longitude }, !me.isOnline); }}>
          {me.isOnline ? 'Move here' : 'Go online here'}
        </Button>
        {target && <Button size="sm" variant="outline" onClick={step}><Navigation className="h-4 w-4" />Move toward {target.name}</Button>}
      </div>
    </div>
  );
}

function OnlineCard({ me, testMode, setTestMode }) {
  const refresh = useRefreshRider();
  const [error, setError] = useState(null);
  const m = useMutation({
    mutationFn: async (goOnline) => {
      if (!goOnline) return api.put('/rider/me/online', { isOnline: false });
      const pos = await getPosition();
      return api.put('/rider/me/online', { isOnline: true, ...pos });
    },
    onSuccess: () => { setError(null); refresh(); },
    onError: (e) => setError(e.response ? toApiError(e).message : e.message),
  });
  useLocationReporting(me.isOnline && !testMode, () => {});
  const approved = me.status === 'APPROVED';
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-4">
        <span className={cn('grid h-12 w-12 place-items-center rounded-2xl', me.isOnline ? 'bg-leaf-50 text-leaf-500' : 'bg-ink-100 text-ink-500')}><Power className="h-6 w-6" /></span>
        <div className="flex-1">
          <p className="text-lg font-bold">{me.isOnline ? 'You’re online' : 'You’re offline'}</p>
          <p className="text-sm text-ink-500">{me.isOnline ? (me.activeDelivery ? 'On a delivery. Your location is shared with the customer.' : 'Waiting for delivery requests near you.') : 'Go online to receive delivery requests nearby.'}</p>
        </div>
        <Button size="lg" variant={me.isOnline ? 'outline' : 'primary'} disabled={!approved || !!me.activeDelivery} loading={m.isPending} onClick={() => m.mutate(!me.isOnline)}>
          {me.isOnline ? 'Go offline' : 'Go online'}
        </Button>
      </div>
      {error && <Alert className="mt-4">{error}</Alert>}
      {import.meta.env.DEV && approved && (
        <div className="mt-4">
          {testMode || error ? <TestLocation me={me} onDone={() => { setTestMode(true); setError(null); }} />
            : <button type="button" className="text-xs text-ink-400 underline" onClick={() => setTestMode(true)}>Use a test location (development)</button>}
        </div>
      )}
    </Card>
  );
}

function Countdown({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
  return <Badge tone={s < 15 ? 'danger' : 'warning'}><Clock className="h-3 w-3" />{s}s</Badge>;
}

function OfferCard({ offer }) {
  const refresh = useRefreshRider();
  const toast = useToast();
  const d = offer.delivery;
  const act = useMutation({
    mutationFn: (action) => api.post(`/rider/offers/${offer.id}/${action}`),
    onSuccess: (_, action) => { refresh(); if (action === 'accept') toast({ tone: 'success', title: 'Delivery accepted', message: `Head to ${d.restaurantName}.` }); },
    onError: (e) => { refresh(); toast({ tone: 'error', title: 'Couldn’t do that', message: toApiError(e).message }); },
  });
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">New request · {d.orderCode}</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatNaira(d.riderEarning)}</p>
        </div>
        <Countdown until={offer.expiresAt} />
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex gap-2"><Store className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /><span><strong>{d.restaurantName}</strong>{offer.pickupKm != null && <span className="text-ink-500"> · {offer.pickupKm} km from you</span>}<br /><span className="text-ink-500">{d.pickupAddress}</span></span></li>
        <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-700" /><span>{d.dropoffAddress}<br /><span className="text-ink-500">{d.distanceKm} km trip · {d.itemCount} item{d.itemCount === 1 ? '' : 's'}</span></span></li>
      </ul>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="outline" loading={act.isPending && act.variables === 'reject'} disabled={act.isPending} onClick={() => act.mutate('reject')}>Decline</Button>
        <Button loading={act.isPending && act.variables === 'accept'} disabled={act.isPending} onClick={() => act.mutate('accept')}>Accept</Button>
      </div>
    </Card>
  );
}

const STEPS = { ASSIGNED: 'Go to the restaurant', PICKED_UP: 'Order collected', IN_TRANSIT: 'Deliver to the customer' };

function ActiveDelivery({ me }) {
  const d = me.activeDelivery;
  const refresh = useRefreshRider();
  const toast = useToast();
  const [codeOpen, setCodeOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(null);
  const act = useMutation({
    mutationFn: ({ action, body }) => api.post(`/rider/deliveries/${d.id}/${action}`, body ?? {}),
    onSuccess: (_, { action }) => {
      refresh();
      if (action === 'deliver') { setCodeOpen(false); setCode(''); toast({ tone: 'success', title: 'Delivered!', message: `${formatNaira(d.riderEarning)} added to your earnings.` }); }
      if (action === 'release') { setReleaseOpen(false); toast({ title: 'Delivery handed back', message: 'We’re offering it to another rider.' }); }
    },
    onError: (e, { action }) => {
      const err = toApiError(e);
      if (action === 'deliver') setCodeError(err.message); else toast({ tone: 'error', title: 'Couldn’t update', message: err.message });
    },
  });
  const next = {
    ASSIGNED: { label: 'I’ve picked up the order', action: 'pickup' },
    PICKED_UP: { label: 'Start trip to customer', action: 'start' },
    IN_TRANSIT: { label: 'Complete delivery', action: 'deliver' },
  }[d.status];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <DeliveryMap
        className="h-80 xl:h-[520px]"
        restaurant={{ latitude: d.pickupLat, longitude: d.pickupLng, name: d.restaurantName }}
        dropoff={{ latitude: d.dropoffLat, longitude: d.dropoffLng, label: d.customerName }}
        rider={me.currentLat != null ? { latitude: me.currentLat, longitude: me.currentLng, label: 'You' } : null}
      />
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <Badge tone="brand"><Bike className="h-3 w-3" />{STEPS[d.status]}</Badge>
          <span className="text-sm font-semibold tabular-nums">{formatNaira(d.riderEarning)}</span>
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-400">Order {d.orderCode} · {d.itemCount} item{d.itemCount === 1 ? '' : 's'}</p>
        <div className={cn('mt-4 rounded-xl p-3', d.status === 'ASSIGNED' ? 'bg-brand-50' : 'bg-ink-50')}>
          <p className="text-sm font-semibold">Pick up · {d.restaurantName}</p>
          <p className="text-sm text-ink-600">{d.pickupAddress}</p>
          {d.restaurantPhone && <a href={`tel:${d.restaurantPhone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><Phone className="h-3.5 w-3.5" />Call restaurant</a>}
        </div>
        <div className={cn('mt-2 rounded-xl p-3', d.status !== 'ASSIGNED' ? 'bg-brand-50' : 'bg-ink-50')}>
          <p className="text-sm font-semibold">Drop off · {d.customerName}</p>
          <p className="text-sm text-ink-600">{d.dropoffAddress}</p>
          {d.customerPhone && <a href={`tel:${d.customerPhone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><Phone className="h-3.5 w-3.5" />Call customer</a>}
        </div>
        {d.instructions && <p className="mt-3 rounded-xl bg-saffron-100/60 p-3 text-sm"><strong>Note:</strong> {d.instructions}</p>}
        <ul className="mt-3 text-sm text-ink-600">{d.items.map((i) => <li key={i.productName}>{i.quantity} × {i.productName}</li>)}</ul>
        <Button size="lg" className="mt-5 w-full" loading={act.isPending && act.variables?.action === next.action} onClick={() => (next.action === 'deliver' ? (setCodeError(null), setCodeOpen(true)) : act.mutate({ action: next.action }))}>
          {next.label}
        </Button>
        {d.status === 'ASSIGNED' && <button type="button" onClick={() => setReleaseOpen(true)} className="mt-3 w-full text-center text-sm text-ink-500 hover:text-red-600">I can’t make this delivery</button>}
      </Card>

      <Modal open={codeOpen} onClose={() => setCodeOpen(false)} title="Handover code" size="sm">
        <form className="p-6" onSubmit={(e) => { e.preventDefault(); act.mutate({ action: 'deliver', body: { code } }); }}>
          <h2 className="pr-10 text-lg font-bold">Ask for the handover code</h2>
          <p className="mt-1 text-sm text-ink-600">{d.customerName} can see a 4-digit code on their order page. Enter it to confirm you handed over the food.</p>
          <Input className="mt-4" label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={codeError} autoFocus />
          <Button type="submit" size="lg" className="mt-4 w-full" disabled={code.length < 4} loading={act.isPending}>Confirm delivery</Button>
        </form>
      </Modal>
      <Modal open={releaseOpen} onClose={() => setReleaseOpen(false)} title="Hand back delivery" size="sm">
        <ReleaseForm onSubmit={(reason) => act.mutate({ action: 'release', body: reason ? { reason } : {} })} loading={act.isPending} />
      </Modal>
    </div>
  );
}

function ReleaseForm({ onSubmit, loading }) {
  const [reason, setReason] = useState('');
  const reasons = ['Bike problem', 'Too far', 'Emergency', 'Restaurant unreachable'];
  return (
    <form className="p-6" onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim()); }}>
      <h2 className="pr-10 text-lg font-bold">Hand this delivery back?</h2>
      <p className="mt-1 text-sm text-ink-600">We’ll offer it to another rider straight away. Only do this before you collect the food.</p>
      <div className="mt-4 flex flex-wrap gap-2">{reasons.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className={cn('rounded-full border px-3 py-1 text-sm', reason === r ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ink-200')}>{r}</button>)}</div>
      <Button type="submit" variant="danger" className="mt-5 w-full" loading={loading}>Hand back</Button>
    </form>
  );
}

export default function RiderHomePage() {
  const { data: me } = useRiderMe();
  const [testMode, setTestMode] = useState(false);
  return (
    <div className="space-y-6">
      <OnlineCard me={me} testMode={testMode} setTestMode={setTestMode} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Today’s earnings" value={formatNaira(me.today.earnings)} icon={Wallet} />
        <StatTile label="Deliveries today" value={me.today.deliveries} icon={Bike} />
        <StatTile label="Rating" value={me.ratingCount ? me.ratingAvg.toFixed(1) : '—'} hint={`${me.ratingCount} ratings`} />
      </div>
      {me.activeDelivery ? (
        <section>
          <h2 className="mb-3 text-lg font-bold">Current delivery</h2>
          <ActiveDelivery me={me} />
        </section>
      ) : (
        <section>
          <h2 className="mb-3 text-lg font-bold">Delivery requests</h2>
          {me.offers.length ? <div className="grid gap-4 lg:grid-cols-2">{me.offers.map((o) => <OfferCard key={o.id} offer={o} />)}</div>
            : <EmptyState icon={Bike} title={me.isOnline ? 'No requests right now' : 'You’re offline'} message={me.isOnline ? 'Requests from nearby restaurants show up here with a sound. Keep this page open.' : 'Go online to start receiving requests.'} />}
        </section>
      )}
    </div>
  );
}
