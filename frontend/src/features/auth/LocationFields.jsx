import { useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';
import { Button, Input, Select } from '../../components/ui';
import { useLocations } from '../../hooks/useLocations';

/**
 * Street + city + area pickers that also set latitude/longitude.
 * Area picks the area centre; "Use my location" sets exact GPS coordinates.
 * `prefix` is the form path ('' or 'restaurant.').
 */
export default function LocationFields({ form, prefix = '' }) {
  const { data: cities = [], isLoading } = useLocations();
  const [gps, setGps] = useState({ state: 'idle', message: '' });
  const p = (k) => `${prefix}${k}`;
  const get = (k) => p(k).split('.').reduce((o, key) => o?.[key], form.values);

  const city = cities.find((c) => c.city === get('city'));

  const chooseCity = (name) => {
    const c = cities.find((x) => x.city === name);
    form.set(p('city'), name);
    form.set(p('state'), c?.state ?? '');
    form.set(p('area'), '');
  };
  const chooseArea = (name) => {
    const a = city?.areas.find((x) => x.name === name);
    form.set(p('area'), name);
    if (a && gps.state !== 'done') { form.set(p('latitude'), a.latitude); form.set(p('longitude'), a.longitude); }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return setGps({ state: 'error', message: 'Your browser can’t share location.' });
    setGps({ state: 'loading', message: '' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        form.set(p('latitude'), Number(pos.coords.latitude.toFixed(6)));
        form.set(p('longitude'), Number(pos.coords.longitude.toFixed(6)));
        setGps({ state: 'done', message: `Pinned to your location (±${Math.round(pos.coords.accuracy)} m).` });
      },
      (err) => setGps({ state: 'error', message: err.code === 1 ? 'Location permission was denied. The area centre will be used.' : 'Couldn’t get your location. The area centre will be used.' }),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="space-y-4">
      <Input label="Street address" placeholder="e.g. 12 Admiralty Way" icon={MapPin} {...form.bind(p('street'))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="City" value={get('city') ?? ''} onChange={(e) => chooseCity(e.target.value)} error={form.fieldErrors[p('city')]} disabled={isLoading}>
          <option value="">Select city</option>
          {cities.map((c) => <option key={c.city}>{c.city}</option>)}
        </Select>
        <Select label="Area" value={get('area') ?? ''} onChange={(e) => chooseArea(e.target.value)} error={form.fieldErrors[p('area')] || form.fieldErrors[p('latitude')]} disabled={!city}>
          <option value="">{city ? 'Select area' : 'Choose a city first'}</option>
          {city?.areas.map((a) => <option key={a.name}>{a.name}</option>)}
        </Select>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="soft" size="sm" onClick={useMyLocation} loading={gps.state === 'loading'}><Crosshair className="h-4 w-4" aria-hidden />Use my exact location</Button>
        {gps.message && <span className={gps.state === 'error' ? 'text-sm text-amber-700' : 'text-sm text-leaf-500'}>{gps.message}</span>}
      </div>
    </div>
  );
}
