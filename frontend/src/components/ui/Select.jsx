import { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/format';

const Select = forwardRef(function Select({ label, error, hint, className, id, children, ...props }, ref) {
  const autoId = useId();
  const selectId = id || autoId;
  return (
    <div className={cn('w-full', className)}>
      {label && <label htmlFor={selectId} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={!!error || undefined}
          className={cn(
            'h-12 w-full appearance-none rounded-xl border bg-white pl-4 pr-10 text-[15px] text-ink-900 transition',
            'focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100',
            error ? 'border-red-400' : 'border-ink-200',
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
      </div>
      {error ? <p className="mt-1.5 text-sm text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-sm text-ink-500">{hint}</p> : null}
    </div>
  );
});
export default Select;
