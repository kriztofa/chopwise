import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, UtensilsCrossed } from 'lucide-react';
import { useSearch } from '../hooks/useCatalog';
import { EmptyState, ErrorState, SmartImage, Skeleton } from '../components/ui';
import RestaurantCard from '../features/restaurants/RestaurantCard';
import { cn, formatNaira } from '../lib/format';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const city = params.get('city') || localStorage.getItem('cw_city') || 'Lagos';
  const maxPrice = params.get('maxPrice') || '';
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const search = useSearch({ q, city, maxPrice });

  const submit = (e) => { e.preventDefault(); const p = new URLSearchParams(params); p.set('q', text.trim()); setParams(p); };
  const setMax = (v) => { const p = new URLSearchParams(params); if (v && v !== maxPrice) p.set('maxPrice', v); else p.delete('maxPrice'); setParams(p); };

  return (
    <div className="container-page py-8">
      <form onSubmit={submit} role="search" className="flex max-w-2xl items-center gap-2 rounded-full bg-white px-4 shadow-[var(--shadow-card)] ring-1 ring-ink-100">
        <Search className="h-5 w-5 text-ink-400" aria-hidden />
        <label className="sr-only" htmlFor="q">Search</label>
        <input id="q" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Search restaurants or dishes" className="h-14 w-full bg-transparent text-base focus:outline-none" />
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-500">In {city} ·</span>
        {['3000', '5000', '10000'].map((p) => (
          <button key={p} type="button" onClick={() => setMax(p)} aria-pressed={maxPrice === p} className={cn('rounded-full px-3 py-1.5 font-semibold ring-1', maxPrice === p ? 'bg-ink-900 text-white ring-ink-900' : 'bg-white ring-ink-200')}>Dishes under ₦{Number(p).toLocaleString()}</button>
        ))}
      </div>

      {!q ? (
        <div className="mt-10"><EmptyState icon={Search} title="What are you craving?" message="Search for a dish like “jollof” or a restaurant name." /></div>
      ) : search.isLoading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : search.isError ? (
        <div className="mt-8"><ErrorState error={search.error} onRetry={search.refetch} /></div>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="dishes">
            <h2 id="dishes" className="text-xl font-bold">Dishes <span className="text-ink-400">({search.data.products.length})</span></h2>
            {search.data.products.length === 0 ? <p className="mt-2 text-sm text-ink-500">No dishes match “{q}”.</p> : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {search.data.products.map((p) => (
                  <Link key={p.id} to={`/restaurants/${p.restaurant.slug}`} className="flex gap-4 rounded-2xl border border-ink-100 bg-white p-3 transition hover:shadow-[var(--shadow-card)]">
                    <SmartImage src={p.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl" />
                    <div className="min-w-0">
                      <p className="font-bold">{p.name}</p>
                      <p className="text-sm text-ink-500">{p.restaurant.name} · {p.restaurant.area}{!p.restaurant.isOpenNow && ' · Closed now'}</p>
                      <p className="mt-1 font-bold">{formatNaira(p.price)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
          <section className="mt-10" aria-labelledby="rests">
            <h2 id="rests" className="text-xl font-bold">Restaurants <span className="text-ink-400">({search.data.restaurants.length})</span></h2>
            {search.data.restaurants.length === 0 ? <p className="mt-2 text-sm text-ink-500">No restaurants match “{q}”.</p> : (
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{search.data.restaurants.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>
            )}
          </section>
          {!search.data.products.length && !search.data.restaurants.length && (
            <div className="mt-8"><EmptyState icon={UtensilsCrossed} title={`Nothing for “${q}” yet`} message="Try a different dish or check the spelling." /></div>
          )}
        </>
      )}
    </div>
  );
}
