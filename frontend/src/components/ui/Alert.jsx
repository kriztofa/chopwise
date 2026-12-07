import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/format';
const tones = {
  error: ['bg-red-50 text-red-800 ring-red-100', AlertCircle],
  success: ['bg-leaf-50 text-emerald-800 ring-emerald-100', CheckCircle2],
  info: ['bg-saffron-100/60 text-amber-900 ring-saffron-300/50', Info],
};
export default function Alert({ tone = 'error', children, className }) {
  if (!children) return null;
  const [cls, Icon] = tones[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex gap-2.5 rounded-xl px-4 py-3 text-sm ring-1', cls, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
