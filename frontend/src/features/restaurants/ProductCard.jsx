import { Plus } from 'lucide-react';
import { SmartImage } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';

export default function ProductCard({ product, onSelect }) {
  return (
    <button type="button" onClick={() => onSelect(product)}
      className={cn('group flex w-full gap-4 rounded-2xl border border-ink-100 bg-white p-3 text-left transition hover:border-ink-200 hover:shadow-[var(--shadow-card)]', !product.isAvailable && 'opacity-60')}>
      <div className="min-w-0 flex-1 py-1">
        <h4 className="font-bold text-ink-900">{product.name}</h4>
        {product.description && <p className="mt-1 line-clamp-2 text-sm text-ink-500">{product.description}</p>}
        <p className="mt-2 font-bold text-ink-900">{formatNaira(product.price)}</p>
        {!product.isAvailable && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-red-600">Sold out</p>}
      </div>
      <div className="relative shrink-0">
        <SmartImage src={product.imageUrl} alt="" className="h-24 w-24 rounded-xl sm:h-28 sm:w-28" />
        {product.isAvailable && (
          <span className="absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-white text-brand-600 shadow-[var(--shadow-card)] ring-1 ring-ink-100 transition group-hover:bg-brand-500 group-hover:text-white">
            <Plus className="h-5 w-5" aria-hidden />
          </span>
        )}
      </div>
    </button>
  );
}
