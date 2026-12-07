import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, MapPin, Phone, Search, ShoppingBag, Star } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, EmptyState, ErrorState, Rating, Skeleton, SmartImage } from '../components/ui';
import ProductCard from '../features/restaurants/ProductCard';
import ProductModal from '../features/cart/ProductModal';
import { useCart } from '../hooks/useCart';
import { cn, formatNaira } from '../lib/format';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtHours = (h) => (h.isClosed ? 'Closed' : h.opensAt === h.closesAt ? 'Open 24 hours' : `${h.opensAt} – ${h.closesAt}`);

export default function RestaurantPage() {
  const { slug } = useParams();
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('');
  const { cart } = useCart();
  const q = useQuery({ queryKey: ['restaurant', slug], queryFn: async () => (await api.get(`/restaurants/${slug}`)).data.data });
  const r = q.data;

  const menu = useMemo(() => {
    if (!r) return [];
    const f = filter.trim().toLowerCase();
    if (!f) return r.menu;
    return r.menu.map((s) => ({ ...s, products: s.products.filter((p) => p.name.toLowerCase().includes(f) || p.description?.toLowerCase().includes(f)) })).filter((s) => s.products.length);
  }, [r, filter]);

  if (q.isLoading) return (
    <div className="container-page py-8"><Skeleton className="h-64 w-full rounded-3xl" /><Skeleton className="mt-6 h-8 w-1/3" /><div className="mt-6 grid gap-4 md:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32" />)}</div></div>
  );
  if (q.isError) return <div className="container-page py-10"><ErrorState title={q.error.status === 404 ? 'Restaurant not found' : 'Couldn’t load this restaurant'} error={q.error} onRetry={q.error.status === 404 ? undefined : q.refetch} /></div>;

  const cartHere = cart?.restaurant?.id === r.id && cart.itemCount > 0;
  const todayIdx = new Date().getDay();

  return (
    <div className="pb-28">
      <div className="relative">
        <SmartImage src={r.coverUrl} alt={r.name} className="h-56 sm:h-72 lg:h-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-ink-900/10 to-transparent" />
        <Link to="/" className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 text-sm font-semibold shadow-sm backdrop-blur hover:bg-white sm:left-8"><ArrowLeft className="h-4 w-4" />All restaurants</Link>
        <div className="container-page absolute inset-x-0 bottom-0 pb-6 text-white">
          <div className="flex flex-wrap items-center gap-2">
            {r.canOrder ? <Badge tone="success">Open now</Badge> : <Badge tone="dark">{r.isOpenNow ? 'Not taking orders' : `Closed · ${r.nextOpening ?? 'check hours'}`}</Badge>}
            {r.cuisineTags.map((t) => <Badge key={t} tone="dark">{t}</Badge>)}
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{r.name}</h1>
        </div>
      </div>

      <div className="container-page mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-600">
            <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-saffron-400 text-saffron-400" />{r.ratingCount ? `${r.ratingAvg.toFixed(1)} (${r.ratingCount} ratings)` : 'New'}</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" />{r.avgPrepMinutes + 15}–{r.avgPrepMinutes + 30} min</span>
            <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" />{r.area}, {r.city}</span>
            {r.minOrderAmount > 0 && <span>Min. order {formatNaira(r.minOrderAmount)}</span>}
          </div>
          {r.description && <p className="mt-3 max-w-2xl text-ink-600">{r.description}</p>}

          <div className="sticky top-16 z-20 -mx-4 mt-6 border-b border-ink-100 bg-cream/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <div className="flex items-center gap-3">
              <label className="relative w-full max-w-xs">
                <span className="sr-only">Search the menu</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search menu" className="h-10 w-full rounded-full border border-ink-200 bg-white pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
              </label>
              <nav aria-label="Menu sections" className="scrollbar-none flex gap-1 overflow-x-auto">
                {r.menu.map((s) => <a key={s.id} href={`#sec-${s.id}`} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-ink-600 hover:bg-ink-100">{s.name}</a>)}
              </nav>
            </div>
          </div>

          {menu.length === 0 ? (
            <div className="mt-6"><EmptyState title={filter ? 'No dishes match' : 'Menu coming soon'} message={filter ? `Nothing called “${filter}” here.` : 'This restaurant hasn’t added dishes yet.'} /></div>
          ) : menu.map((s) => (
            <section key={s.id} id={`sec-${s.id}`} className="scroll-mt-32 pt-8" aria-labelledby={`h-${s.id}`}>
              <h2 id={`h-${s.id}`} className="text-xl font-bold">{s.name}</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {s.products.map((p) => <ProductCard key={p.id} product={p} onSelect={setSelected} />)}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-6 lg:pt-2">
          <div className="rounded-2xl border border-ink-100 bg-white p-5">
            <h3 className="font-bold">Opening hours</h3>
            <ul className="mt-3 space-y-1.5 text-sm">
              {r.openingHours.map((h) => (
                <li key={h.dayOfWeek} className={cn('flex justify-between', h.dayOfWeek === todayIdx ? 'font-bold text-ink-900' : 'text-ink-600')}>
                  <span>{DAYS[h.dayOfWeek]}</span><span>{fmtHours(h)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-center gap-2 text-sm text-ink-600"><MapPin className="h-4 w-4 shrink-0" />{r.street}, {r.area}</p>
            <a href={`tel:${r.phone}`} className="mt-2 flex items-center gap-2 text-sm text-ink-600 hover:text-brand-600"><Phone className="h-4 w-4" />{r.phone}</a>
          </div>
          {r.reviews.length > 0 && (
            <div className="rounded-2xl border border-ink-100 bg-white p-5">
              <h3 className="font-bold">Recent reviews</h3>
              <ul className="mt-3 space-y-4">
                {r.reviews.map((rv) => (
                  <li key={rv.id} className="text-sm">
                    <div className="flex items-center justify-between"><span className="font-semibold">{rv.author}</span><Rating value={rv.rating} count={1} /></div>
                    {rv.comment && <p className="mt-1 text-ink-600">{rv.comment}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {cartHere && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-white/95 p-3 backdrop-blur sm:bottom-6 sm:left-1/2 sm:w-auto sm:-translate-x-1/2 sm:rounded-full sm:border sm:p-2 sm:shadow-[var(--shadow-lift)]">
          <Link to="/cart" className="block">
            <Button size="lg" className="w-full sm:w-96"><ShoppingBag className="h-5 w-5" />View cart · {cart.itemCount} item{cart.itemCount > 1 ? 's' : ''} · {formatNaira(cart.subtotal)}</Button>
          </Link>
        </div>
      )}

      {selected && <ProductModal product={selected} restaurant={r} onClose={() => setSelected(null)} />}
    </div>
  );
}
