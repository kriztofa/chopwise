import { cn } from '../../lib/format';
const tones = {
  neutral: 'bg-ink-100 text-ink-700',
  brand: 'bg-brand-50 text-brand-700',
  success: 'bg-leaf-50 text-leaf-500',
  warning: 'bg-saffron-100 text-amber-800',
  danger: 'bg-red-50 text-red-700',
  dark: 'bg-ink-900/85 text-white backdrop-blur',
};
export default function Badge({ tone = 'neutral', className, ...props }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', tones[tone], className)} {...props} />;
}
