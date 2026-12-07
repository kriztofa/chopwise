import { SlidersHorizontal } from 'lucide-react';
import { cn } from '../../lib/format';

const chip = (on) => cn('shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition', on ? 'bg-ink-900 text-white ring-ink-900' : 'bg-white text-ink-700 ring-ink-200 hover:ring-ink-300');

/** Rating, price, open-now and sort filters. Values live in the URL. */
export default function FilterBar({ value, onChange }) {
  const set = (k, v) => onChange({ ...value, [k]: value[k] === v ? '' : v });
  return (
    <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
      <SlidersHorizontal className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
      <button type="button" className={chip(value.openNow === 'true')} aria-pressed={value.openNow === 'true'} onClick={() => set('openNow', 'true')}>Open now</button>
      <button type="button" className={chip(value.minRating === '4')} aria-pressed={value.minRating === '4'} onClick={() => set('minRating', '4')}>Rated 4+</button>
      {['3000', '5000', '10000'].map((p) => (
        <button key={p} type="button" className={chip(value.maxPrice === p)} aria-pressed={value.maxPrice === p} onClick={() => set('maxPrice', p)}>Under ₦{Number(p).toLocaleString()}</button>
      ))}
      <label className="ml-auto shrink-0">
        <span className="sr-only">Sort by</span>
        <select value={value.sort || 'rating'} onChange={(e) => onChange({ ...value, sort: e.target.value })} className="h-9 rounded-full border border-ink-200 bg-white px-3 text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-brand-100">
          <option value="rating">Top rated</option>
          <option value="fastest">Fastest</option>
          <option value="name">A–Z</option>
        </select>
      </label>
    </div>
  );
}
