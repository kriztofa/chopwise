import { Minus, Plus, Trash2 } from 'lucide-react';
import { cn } from '../../lib/format';

export default function QuantityStepper({ value, onChange, min = 1, max = 50, disabled, size = 'md', removable }) {
  const btn = cn('grid place-items-center rounded-full text-ink-700 transition hover:bg-ink-200 disabled:opacity-40', size === 'sm' ? 'h-7 w-7' : 'h-9 w-9');
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-ink-100 p-0.5">
      <button type="button" className={btn} disabled={disabled || (!removable && value <= min)} onClick={() => onChange(value - 1)} aria-label={removable && value <= 1 ? 'Remove item' : 'Decrease quantity'}>
        {removable && value <= 1 ? <Trash2 className="h-3.5 w-3.5 text-red-600" /> : <Minus className="h-3.5 w-3.5" />}
      </button>
      <span className={cn('min-w-6 text-center font-bold tabular-nums', size === 'sm' ? 'text-sm' : '')} aria-live="polite">{value}</span>
      <button type="button" className={btn} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label="Increase quantity"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}
