import { AlertTriangle } from 'lucide-react';
import Button from './Button';
export default function ErrorState({ title = 'Something went wrong', error, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-[var(--radius-card)] border border-red-100 bg-red-50/50 px-6 py-12 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-red-100 text-red-600"><AlertTriangle className="h-7 w-7" aria-hidden /></div>
      <h3 className="text-lg font-bold text-ink-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-600">{error?.message || 'Please try again in a moment.'}</p>
      {onRetry && <Button variant="outline" className="mt-5" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
