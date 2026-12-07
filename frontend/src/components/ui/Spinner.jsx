import { Loader2 } from 'lucide-react';
export default function Spinner({ label = 'Loading' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-ink-500">
      <Loader2 className="h-5 w-5 animate-spin text-brand-500" aria-hidden />
      <span className="text-sm">{label}…</span>
    </div>
  );
}
