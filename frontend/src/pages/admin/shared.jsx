import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Button, EmptyState, ErrorState, Modal, Skeleton } from '../../components/ui';
import { cn } from '../../lib/format';

/** Paged list from an /admin endpoint; returns the query plus filter state helpers. */
export function useAdminList(path, initial = {}) {
  const [params, setParams] = useState({ page: 1, ...initial });
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  const q = useQuery({ queryKey: ['admin', path, clean], queryFn: async () => (await api.get(`/admin${path}`, { params: clean })).data, placeholderData: keepPreviousData });
  const set = (k, v) => setParams((p) => ({ ...p, [k]: v, ...(k !== 'page' ? { page: 1 } : {}) }));
  return { q, params, set };
}

/** Mutation that refreshes admin queries and shows a toast. */
export function useAdminAction(fn, { success, onDone } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, vars) => { qc.invalidateQueries({ queryKey: ['admin'] }); if (success) toast({ tone: 'success', title: typeof success === 'function' ? success(r, vars) : success }); onDone?.(r, vars); },
    onError: (e) => toast({ tone: 'error', title: 'Couldn’t save', message: toApiError(e).message }),
  });
}

export function PageHead({ title, description, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>{description && <p className="text-ink-500">{description}</p>}</div>
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search' }) {
  const [v, setV] = useState(value ?? '');
  return (
    <form onSubmit={(e) => { e.preventDefault(); onChange(v.trim()); }} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
      <input value={v} onChange={(e) => setV(e.target.value)} onBlur={() => onChange(v.trim())} placeholder={placeholder} aria-label={placeholder}
        className="h-10 w-64 max-w-full rounded-xl border border-ink-200 bg-white pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none" />
    </form>
  );
}

export function Chips({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([v, l, count]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cn('rounded-full px-3.5 py-1.5 text-sm font-semibold transition', value === v ? 'bg-ink-900 text-white' : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50')}>
          {l}{count > 0 && <span className="ml-1.5 rounded-full bg-brand-500 px-1.5 text-[11px] text-white">{count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Table frame with loading, error, empty and pagination states. */
export function DataTable({ q, columns, row, empty = 'Nothing here.', onPage, page }) {
  if (q.isLoading) return <div className="space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const rows = q.data.data;
  return (
    <div>
      <div className={cn('overflow-x-auto rounded-[var(--radius-card)] border border-ink-100 bg-white transition-opacity', q.isFetching && 'opacity-70')}>
        {rows.length ? (
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-ink-100 text-left text-ink-500">{columns.map((c) => <th key={c} className="px-4 py-3 font-medium">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{rows.map(row)}</tbody>
          </table>
        ) : <EmptyState title={empty} message="Try another filter." />}
      </div>
      {q.data.meta?.pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
          <span className="text-sm text-ink-500">Page {page} of {q.data.meta.pages} · {q.data.meta.total} total</span>
          <Button variant="outline" size="sm" disabled={page >= q.data.meta.pages} onClick={() => onPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}

/** Ask for a reason before a consequential action (reject, suspend, cancel). */
export function ReasonModal({ open, title, message, confirm, tone = 'danger', required = true, loading, onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <form className="p-6" onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim()); }}>
        <h2 className="pr-10 text-lg font-bold">{title}</h2>
        {message && <p className="mt-1 text-sm text-ink-600">{message}</p>}
        <label htmlFor="reason" className="mt-4 block text-sm font-medium text-ink-700">Reason {required ? '' : <span className="text-ink-400">(optional)</span>}</label>
        <textarea id="reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1.5 w-full rounded-xl border border-ink-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none" />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={tone} disabled={required && reason.length < 3} loading={loading}>{confirm}</Button>
        </div>
      </form>
    </Modal>
  );
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const APPROVAL_TONE = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', SUSPENDED: 'danger' };
export const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');
