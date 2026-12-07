import { forwardRef, useId } from 'react';
import { cn } from '../../lib/format';

const Input = forwardRef(function Input({ label, error, hint, icon: Icon, className, id, ...props }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className={cn('w-full', className)}>
      {label && <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink-700">{label}</label>}
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ink-400" aria-hidden />}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
          className={cn(
            'h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-ink-900 placeholder:text-ink-400 transition',
            'focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100',
            Icon && 'pl-10',
            error ? 'border-red-400' : 'border-ink-200',
          )}
          {...props}
        />
      </div>
      {error ? (
        <p id={`${inputId}-err`} className="mt-1.5 text-sm text-red-600">{error}</p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-sm text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
});
export default Input;
