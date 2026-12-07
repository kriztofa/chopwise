import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home, MapPin, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useForm } from '../../hooks/useForm';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton } from '../../components/ui';
import LocationFields from '../../features/auth/LocationFields';

const blank = { label: 'Home', street: '', area: '', city: '', state: '', latitude: '', longitude: '', instructions: '' };

export function AddressForm({ initial, onDone, onCancel }) {
  const form = useForm({ ...blank, ...initial, instructions: initial?.instructions ?? '' });
  const onSubmit = form.submit(async (v) => {
    const body = {
      label: v.label, street: v.street, area: v.area, city: v.city, state: v.state,
      latitude: v.latitude, longitude: v.longitude, instructions: v.instructions || null,
    };
    if (initial?.id) await api.patch(`/me/addresses/${initial.id}`, body);
    else await api.post('/me/addresses', body);
    onDone();
  });
  return (
    <Card className="p-6">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <h3 className="font-bold">{initial?.id ? 'Edit address' : 'New address'}</h3>
        <Alert>{form.error}</Alert>
        <div className="flex flex-wrap gap-2">
          {['Home', 'Work', 'Other'].map((l) => (
            <button key={l} type="button" onClick={() => form.set('label', l)} aria-pressed={form.values.label === l}
              className={form.values.label === l ? 'rounded-full bg-ink-900 px-4 py-1.5 text-sm font-semibold text-white' : 'rounded-full bg-ink-100 px-4 py-1.5 text-sm font-semibold text-ink-600'}>{l}</button>
          ))}
        </div>
        <LocationFields form={form} />
        <Input label="Directions for the rider (optional)" placeholder="e.g. Blue gate opposite the pharmacy" {...form.bind('instructions')} />
        <div className="flex gap-3">
          <Button type="submit" loading={form.submitting}>Save address</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

export default function AddressesSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null); // null | 'new' | address
  const q = useQuery({ queryKey: ['addresses'], queryFn: async () => (await api.get('/me/addresses')).data.data });
  const refresh = () => qc.invalidateQueries({ queryKey: ['addresses'] });
  const makeDefault = useMutation({ mutationFn: (id) => api.patch(`/me/addresses/${id}`, { isDefault: true }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id) => api.delete(`/me/addresses/${id}`), onSuccess: refresh });

  if (q.isLoading) return <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>;
  if (q.isError) return <ErrorState title="Couldn’t load addresses" error={q.error} onRetry={q.refetch} />;

  return (
    <div className="space-y-4">
      {editing ? (
        <AddressForm initial={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); refresh(); }} />
      ) : (
        <Button onClick={() => setEditing('new')} disabled={q.data.length >= 10}><Plus className="h-4 w-4" aria-hidden />Add address</Button>
      )}
      {(makeDefault.error || remove.error) && <Alert>{(makeDefault.error || remove.error).message}</Alert>}
      {q.data.length === 0 && !editing && <EmptyState icon={MapPin} title="No saved addresses" message="Add where you’d like your food delivered." />}
      {q.data.map((a) => (
        <Card key={a.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="flex gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">{a.label === 'Home' ? <Home className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}</div>
            <div>
              <p className="font-bold">{a.label} {a.isDefault && <Badge tone="success" className="ml-1">Default</Badge>}</p>
              <p className="text-sm text-ink-600">{a.street}, {a.area}, {a.city}</p>
              {a.instructions && <p className="mt-1 text-xs text-ink-400">{a.instructions}</p>}
            </div>
          </div>
          <div className="flex gap-1">
            {!a.isDefault && <Button variant="ghost" size="sm" loading={makeDefault.isPending && makeDefault.variables === a.id} onClick={() => makeDefault.mutate(a.id)}>Set default</Button>}
            <Button variant="ghost" size="sm" onClick={() => setEditing(a)}>Edit</Button>
            <Button variant="ghost" size="sm" aria-label={`Delete ${a.label} address`} loading={remove.isPending && remove.variables === a.id} onClick={() => remove.mutate(a.id)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
