import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useCategories } from '../../hooks/useCatalog';
import { useForm } from '../../hooks/useForm';
import { useToast } from '../../context/ToastContext';
import { Alert, Badge, Button, EmptyState, ErrorState, Input, Modal, Select, Skeleton, SmartImage } from '../../components/ui';
import { cn, formatNaira, toKobo } from '../../lib/format';

const useSections = () => useQuery({ queryKey: ['vendor', 'sections'], queryFn: async () => (await api.get('/vendor/sections')).data.data });
const useProducts = (params) => useQuery({ queryKey: ['vendor', 'products', params], queryFn: async () => (await api.get('/vendor/products', { params })).data.data });

/** Upload a picture through the API; returns its /uploads/... path. */
export async function uploadImage(file, path = '/vendor/uploads') {
  const fd = new FormData();
  fd.append('image', file);
  try {
    return (await api.post(path, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data.data;
  } catch (e) { throw toApiError(e); }
}

function ProductForm({ product, sections, onDone }) {
  const qc = useQueryClient();
  const toast = useToast();
  const categories = useCategories();
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const f = useForm({
    name: product?.name ?? '',
    description: product?.description ?? '',
    price: product ? String(product.price / 100) : '',
    imageUrl: product?.imageUrl ?? '',
    menuSectionId: product?.menuSectionId ?? '',
    categoryId: product?.categoryId ?? '',
    isAvailable: product?.isAvailable ?? true,
  });

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast({ tone: 'error', title: 'That picture is too large', message: 'Use an image under 3 MB.' }); return; }
    setUploading(true);
    try { f.set('imageUrl', (await uploadImage(file)).url); } catch (err) { toast({ tone: 'error', title: 'Upload failed', message: err.message }); } finally { setUploading(false); }
  };

  const save = f.submit(async (v) => {
    const body = {
      name: v.name, description: v.description || null, price: v.price === '' ? undefined : toKobo(v.price),
      imageUrl: v.imageUrl || null, menuSectionId: v.menuSectionId || null, categoryId: v.categoryId || null, isAvailable: v.isAvailable,
    };
    try {
      if (product) await api.patch(`/vendor/products/${product.id}`, body);
      else await api.post('/vendor/products', body);
    } catch (e) { throw toApiError(e); }
    qc.invalidateQueries({ queryKey: ['vendor', 'products'] });
    qc.invalidateQueries({ queryKey: ['vendor', 'sections'] });
    toast({ tone: 'success', title: product ? 'Dish updated' : 'Dish added' });
    onDone();
  });

  return (
    <form onSubmit={save} className="space-y-4 p-6" noValidate>
      <h2 className="pr-10 text-xl font-bold">{product ? 'Edit dish' : 'Add a dish'}</h2>
      {f.error && <Alert>{f.error}</Alert>}
      <div className="flex items-center gap-4">
        <SmartImage src={f.values.imageUrl} alt="" className="h-24 w-24 shrink-0 rounded-2xl" />
        <div className="space-y-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
          <Button variant="outline" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />{f.values.imageUrl ? 'Change photo' : 'Upload photo'}</Button>
          {f.values.imageUrl && <button type="button" className="block text-sm text-ink-500 hover:text-red-600" onClick={() => f.set('imageUrl', '')}>Remove photo</button>}
          <p className="text-xs text-ink-500">JPG, PNG or WebP, up to 3 MB.</p>
          {f.fieldErrors.imageUrl && <p className="text-sm text-red-600">{f.fieldErrors.imageUrl}</p>}
        </div>
      </div>
      <Input label="Name" {...f.bind('name')} placeholder="Jollof rice & chicken" required />
      <div>
        <label htmlFor="dish-desc" className="mb-1.5 block text-sm font-medium text-ink-700">Description <span className="font-normal text-ink-400">(optional)</span></label>
        <textarea id="dish-desc" rows={3} maxLength={1000} {...f.bind('description')}
          className="w-full rounded-xl border border-ink-200 px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
      </div>
      <Input label="Price (₦)" type="number" inputMode="decimal" min="1" step="0.01" {...f.bind('price')} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Menu section" {...f.bind('menuSectionId')}>
          <option value="">More (no section)</option>
          {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select label="Category" {...f.bind('categoryId')} hint="Helps customers find it in browse">
          <option value="">None</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <input type="checkbox" checked={f.values.isAvailable} onChange={(e) => f.set('isAvailable', e.target.checked)} className="h-4 w-4 accent-brand-500" />
        Available to order now
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" loading={f.submitting} disabled={uploading}>{product ? 'Save changes' : 'Add dish'}</Button>
      </div>
    </form>
  );
}

function SectionsPanel({ sections, active, onSelect }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['vendor', 'sections'] }); qc.invalidateQueries({ queryKey: ['vendor', 'products'] }); };
  const fail = (e) => toast({ tone: 'error', title: 'Couldn’t save', message: toApiError(e).message });

  const add = useMutation({ mutationFn: () => api.post('/vendor/sections', { name }), onSuccess: () => { setName(''); refresh(); }, onError: fail });
  const rename = useMutation({ mutationFn: ({ id, name: n }) => api.patch(`/vendor/sections/${id}`, { name: n }), onSuccess: () => { setEditing(null); refresh(); }, onError: fail });
  const remove = useMutation({ mutationFn: (id) => api.delete(`/vendor/sections/${id}`), onSuccess: (_, id) => { if (active === id) onSelect(''); refresh(); toast({ title: 'Section removed', message: 'Its dishes moved to “More”.' }); }, onError: fail });
  const move = useMutation({
    mutationFn: (ids) => api.put('/vendor/sections/order', { ids }),
    onMutate: (ids) => qc.setQueryData(['vendor', 'sections'], (old) => ids.map((id) => old.find((s) => s.id === id))),
    onSettled: refresh, onError: fail,
  });
  const swap = (i, j) => { const ids = sections.map((s) => s.id); [ids[i], ids[j]] = [ids[j], ids[i]]; move.mutate(ids); };

  return (
    <aside className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-4">
      <p className="px-2 text-sm font-semibold text-ink-500">Menu sections</p>
      <ul className="mt-2 space-y-0.5">
        <li><button type="button" onClick={() => onSelect('')} className={cn('w-full rounded-lg px-3 py-2 text-left text-sm font-medium', !active ? 'bg-brand-50 text-brand-700' : 'hover:bg-ink-50')}>All dishes</button></li>
        {sections.map((s, i) => (
          <li key={s.id} className={cn('group flex items-center rounded-lg', active === s.id ? 'bg-brand-50' : 'hover:bg-ink-50')}>
            {editing === s.id ? (
              <form className="flex flex-1 gap-1 p-1" onSubmit={(e) => { e.preventDefault(); rename.mutate({ id: s.id, name: new FormData(e.currentTarget).get('name') }); }}>
                <input name="name" defaultValue={s.name} autoFocus maxLength={80} className="h-8 min-w-0 flex-1 rounded-md border border-ink-200 px-2 text-sm" aria-label="Section name" />
                <Button type="submit" size="sm" className="h-8">Save</Button>
              </form>
            ) : (<>
              <button type="button" onClick={() => onSelect(s.id)} className={cn('min-w-0 flex-1 truncate px-3 py-2 text-left text-sm font-medium', active === s.id && 'text-brand-700')}>
                {s.name} <span className="font-normal text-ink-400">{s._count.products}</span>
              </button>
              <div className="flex shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <IconBtn label={`Move ${s.name} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp /></IconBtn>
                <IconBtn label={`Move ${s.name} down`} disabled={i === sections.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown /></IconBtn>
                <IconBtn label={`Rename ${s.name}`} onClick={() => setEditing(s.id)}><Pencil /></IconBtn>
                <IconBtn label={`Delete ${s.name}`} onClick={() => remove.mutate(s.id)}><Trash2 /></IconBtn>
              </div>
            </>)}
          </li>
        ))}
        <li><button type="button" onClick={() => onSelect('none')} className={cn('w-full rounded-lg px-3 py-2 text-left text-sm font-medium', active === 'none' ? 'bg-brand-50 text-brand-700' : 'hover:bg-ink-50')}>More (no section)</button></li>
      </ul>
      <form className="mt-3 flex gap-2 border-t border-ink-100 pt-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New section" maxLength={80} aria-label="New section name"
          className="h-9 min-w-0 flex-1 rounded-lg border border-ink-200 px-3 text-sm focus:border-brand-400 focus:outline-none" />
        <Button type="submit" size="sm" loading={add.isPending}><Plus className="h-4 w-4" />Add</Button>
      </form>
    </aside>
  );
}

const IconBtn = ({ label, children, ...p }) => (
  <button type="button" aria-label={label} title={label} className="grid h-8 w-7 place-items-center text-ink-400 hover:text-ink-900 disabled:opacity-30 [&>svg]:h-3.5 [&>svg]:w-3.5" {...p}>{children}</button>
);

export default function VendorMenuPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [sectionId, setSectionId] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | product
  const [deleting, setDeleting] = useState(null);
  const sections = useSections();
  const products = useProducts({ ...(sectionId ? { sectionId } : {}), ...(q.trim() ? { q: q.trim() } : {}) });

  const toggle = useMutation({
    mutationFn: (p) => api.patch(`/vendor/products/${p.id}`, { isAvailable: !p.isAvailable }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor', 'products'] }),
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t update', message: toApiError(e).message }),
  });
  const del = useMutation({
    mutationFn: (p) => api.delete(`/vendor/products/${p.id}`),
    onSuccess: () => { setDeleting(null); qc.invalidateQueries({ queryKey: ['vendor', 'products'] }); qc.invalidateQueries({ queryKey: ['vendor', 'sections'] }); toast({ title: 'Dish deleted' }); },
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t delete', message: toApiError(e).message }),
  });

  if (sections.isError) return <ErrorState error={sections.error} onRetry={sections.refetch} />;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Menu</h1>
          <p className="text-ink-500">Prices are what customers pay for each item. Changes show on your page right away.</p>
        </div>
        <Button onClick={() => setEditing('new')} disabled={!sections.data}><Plus className="h-4 w-4" />Add dish</Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        {sections.isLoading ? <Skeleton className="h-64" /> : <SectionsPanel sections={sections.data} active={sectionId} onSelect={setSectionId} />}
        <div>
          <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your dishes" aria-label="Search dishes" />
          <div className="mt-4 overflow-hidden rounded-[var(--radius-card)] border border-ink-100 bg-white">
            {products.isLoading ? <div className="space-y-2 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
              : products.isError ? <ErrorState error={products.error} onRetry={products.refetch} />
              : !products.data.length ? <EmptyState icon={UtensilsCrossed} title={q ? 'No dishes match' : 'No dishes here yet'} message={q ? 'Try another name.' : 'Add your first dish so customers can order it.'} action={!q && <Button size="sm" onClick={() => setEditing('new')}>Add dish</Button>} />
              : (
                <ul className="divide-y divide-ink-100">
                  {products.data.map((p) => (
                    <li key={p.id} className="flex items-center gap-4 p-4">
                      <SmartImage src={p.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className={cn('truncate font-semibold', !p.isAvailable && 'text-ink-400')}>{p.name}</p>
                        <p className="text-sm text-ink-500">{formatNaira(p.price)} · {p.menuSection?.name ?? 'More'}{p.category ? ` · ${p.category.name}` : ''}</p>
                      </div>
                      {!p.isAvailable && <Badge tone="neutral" className="hidden sm:inline-flex">Sold out</Badge>}
                      <label className="flex shrink-0 items-center gap-2 text-sm text-ink-600" title="Available to order">
                        <span className="hidden md:inline">Available</span>
                        <button type="button" role="switch" aria-checked={p.isAvailable} aria-label={`${p.name} available`} onClick={() => toggle.mutate(p)}
                          className={cn('relative h-6 w-11 rounded-full transition', p.isAvailable ? 'bg-brand-500' : 'bg-ink-200')}>
                          <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', p.isAvailable ? 'left-[22px]' : 'left-0.5')} />
                        </button>
                      </label>
                      <IconBtn label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil /></IconBtn>
                      <IconBtn label={`Delete ${p.name}`} onClick={() => setDeleting(p)}><Trash2 /></IconBtn>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add a dish' : 'Edit dish'}>
        {editing && <ProductForm key={editing === 'new' ? 'new' : editing.id} product={editing === 'new' ? null : editing} sections={sections.data ?? []} onDone={() => setEditing(null)} />}
      </Modal>
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete dish" size="sm">
        <div className="p-6">
          <h2 className="pr-10 text-lg font-bold">Delete {deleting?.name}?</h2>
          <p className="mt-2 text-sm text-ink-600">It disappears from your menu and from customers’ carts. Past orders keep their record. To hide it for a while instead, switch off “Available”.</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>Keep it</Button>
            <Button variant="danger" loading={del.isPending} onClick={() => del.mutate(deleting)}>Delete</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
