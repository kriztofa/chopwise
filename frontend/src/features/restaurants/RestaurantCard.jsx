import { Link } from 'react-router-dom';
import { Clock, MapPin } from 'lucide-react';
import { Badge, Card, Rating, SmartImage } from '../../components/ui';
import { cn, formatNaira } from '../../lib/format';

export default function RestaurantCard({ restaurant: r }) {
  return (
    <Link to={`/restaurants/${r.slug}`} className="block rounded-[var(--radius-card)]">
      <Card as="article" interactive className={cn('group h-full overflow-hidden', !r.canOrder && 'opacity-80')}>
        <div className="relative">
          <SmartImage src={r.coverUrl} alt={r.name} className={cn('aspect-[16/10]', !r.canOrder && 'grayscale-[60%]')} imgClassName="transition duration-500 group-hover:scale-[1.04]" />
          {!r.canOrder && <Badge tone="dark" className="absolute left-3 top-3">{r.isOpenNow ? 'Not taking orders' : r.nextOpening ?? 'Closed'}</Badge>}
          <Badge tone="dark" className="absolute bottom-3 right-3"><Clock className="h-3.5 w-3.5" aria-hidden />{r.avgPrepMinutes + 15}–{r.avgPrepMinutes + 30} min</Badge>
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-bold leading-snug text-ink-900">{r.name}</h3>
            <Rating value={r.ratingAvg} count={r.ratingCount} />
          </div>
          <p className="mt-1 line-clamp-1 text-sm text-ink-500">{r.cuisineTags.join(' · ')}</p>
          <div className="mt-3 flex items-center justify-between text-xs text-ink-500">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{r.area}</span>
            {r.minPrice != null && <span>From {formatNaira(r.minPrice)}</span>}
          </div>
        </div>
      </Card>
    </Link>
  );
}

export function RestaurantCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-ink-100 bg-white">
      <div className="aspect-[16/10] animate-pulse bg-ink-100" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-ink-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-ink-100" />
        <div className="h-3 w-full animate-pulse rounded bg-ink-100" />
      </div>
    </div>
  );
}
