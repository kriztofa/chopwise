import { Star } from 'lucide-react';
export default function Rating({ value, count }) {
  if (!count) return <span className="text-xs font-semibold text-ink-500">New</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-800">
      <Star className="h-4 w-4 fill-saffron-400 text-saffron-400" aria-hidden />
      {Number(value).toFixed(1)}
      <span className="font-normal text-ink-400">({count})</span>
    </span>
  );
}
