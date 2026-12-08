import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, ErrorState, Input, Skeleton } from '../../components/ui';
import { PageHead, useAdminAction } from './shared';

export default function AdminCategoriesPage() {
  const q = useQuery({ queryKey: ['admin', 'categories'], queryFn: async () => (await api.get('/admin/categories')).data.data });
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const add = useAdminAction((n) => api.post('/admin/categories', { name: n, sortOrder: (q.data?.length ?? 0) }), { success: 'Category added', onDone: () => setName('') });
  const update = useAdminAction(({ id, ...body }) => api.patch(`/admin/categories/${id}`, body), { success: 'Category updated', onDone: () => setEditing(null) });
  const del = useAdminAction((id) => api.delete(`/admin/categories/${id}`), { success: (r) => (r.data.data.hidden ? 'In use, so it was hidden instead' : 'Category deleted') });
  return (
    <div>
      <PageHead title="Categories" description="Food categories customers browse by. Restaurants tag dishes with them. A category in use is hidden rather than deleted." />
      <form className="mb-4 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) add.mutate(name.trim()); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category, e.g. Swallow" aria-label="New category name" />
        <Button type="submit" className="h-12" loading={add.isPending}>Add</Button>
      </form>
      {q.isLoading ? <Skeleton className="h-64" /> : q.isError ? <ErrorState error={q.error} onRetry={q.refetch} /> : (
        <ul className="divide-y divide-ink-100 rounded-[var(--radius-card)] border border-ink-100 bg-white">
          {q.data.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              {editing === c.id ? (
                <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); update.mutate({ id: c.id, name: new FormData(e.currentTarget).get('name') }); }}>
                  <input name="name" defaultValue={c.name} autoFocus className="h-9 flex-1 rounded-lg border border-ink-200 px-3 text-sm" aria-label="Category name" />
                  <Button type="submit" size="sm">Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                </form>
              ) : (<>
                <div className="flex-1"><p className="font-semibold">{c.name} {!c.isActive && <Badge className="ml-1">Hidden</Badge>}</p><p className="text-xs text-ink-500">{c._count.products} dishes</p></div>
                <Button size="sm" variant="ghost" aria-label={c.isActive ? `Hide ${c.name}` : `Show ${c.name}`} onClick={() => update.mutate({ id: c.id, isActive: !c.isActive })}>{c.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                <Button size="sm" variant="ghost" aria-label={`Rename ${c.name}`} onClick={() => setEditing(c.id)}><Pencil className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => del.mutate(c.id)}><Trash2 className="h-4 w-4" /></Button>
              </>)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
