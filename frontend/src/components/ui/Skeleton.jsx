import { cn } from '../../lib/format';
export default function Skeleton({ className }) {
  return <div aria-hidden className={cn('animate-pulse rounded-xl bg-ink-100', className)} />;
}
