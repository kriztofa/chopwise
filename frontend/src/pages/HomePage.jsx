import { useMemo, useState } from 'react';
import { MapPin, Search, Store } from 'lucide-react';
import { useCategories, useRestaurants } from '../hooks/useCatalog';
import { Button, EmptyState, ErrorState, SmartImage, Skeleton } from '../components/ui';
import RestaurantCard, { RestaurantCardSkeleton } from '../features/restaurants/RestaurantCard';
import { cn } from '../lib/format';

const CITIES = ['Lagos', 'Abuja'];

export default function HomePage() {
  const [city, setCity] = useState('Lagos');
  const [query, setQuery] = useState('');
  const categories = useCategories();
  const restaurants = useRestaurants({ city });

  // Phase 1: client-side name/cuisine filter over the live API result.
  // Phase 3 moves search (restaurants, meals, categories, price, rating) to the server.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return restaurants.data ?? [];
    return (restaurants.data ?? []).filter((r) => r.name.toLowerCase().includes(q) || r.cuisineTags.some((t) => t.toLowerCase().includes(q)));
  }, [restaurants.data, query]);

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_85%_-10%,var(--color-brand-100),transparent),radial-gradient(40rem_24rem_at_0%_100%,var(--color-saffron-100),transparent)]" />
        <div className="container-page grid gap-10 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-sm ring-1 ring-brand-100">
              <span className="h-1.5 w-1.5 rounded-full bg-leaf-500" /> Delivering now in Lagos & Abuja
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight text-ink-900 sm:text-5xl lg:text-6xl">
              Hungry? Your favourite <span className="text-brand-500">bukas</span> & restaurants, at your door.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-600">Order jollof, suya, soups and more from trusted local kitchens, and watch your rider all the way to you.</p>

            <form className="mt-8 flex max-w-xl flex-col gap-2 rounded-3xl bg-white p-2 shadow-[var(--shadow-lift)] ring-1 ring-ink-100 sm:flex-row" onSubmit={(e) => { e.preventDefault(); document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }} role="search">
              <label className="flex items-center gap-2 rounded-2xl bg-ink-50 px-3 sm:w-40">
                <MapPin className="h-4.5 w-4.5 shrink-0 text-brand-500" aria-hidden />
                <span className="sr-only">City</span>
                <select value={city} onChange={(e) => setCity(e.target.value)} className="h-12 w-full bg-transparent text-sm font-semibold focus:outline-none">
                  {CITIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="flex flex-1 items-center gap-2 px-3">
                <Search className="h-4.5 w-4.5 shrink-0 text-ink-400" aria-hidden />
                <span className="sr-only">Search restaurants or cuisines</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search jollof, pizza, suya…" className="h-12 w-full bg-transparent text-[15px] placeholder:text-ink-400 focus:outline-none" />
              </label>
              <Button type="submit" size="lg" className="sm:h-12">Find food</Button>
            </form>
          </div>
          <div className="relative hidden lg:block">
            <SmartImage src="https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1000&q=70" alt="A plate of Nigerian rice dishes" className="aspect-[4/5] rounded-[2rem] shadow-[var(--shadow-lift)]" />
            <div className="absolute -left-8 bottom-10 rounded-2xl bg-white p-4 shadow-[var(--shadow-lift)] ring-1 ring-ink-100">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Average delivery</p>
              <p className="text-2xl font-extrabold text-ink-900">35 min</p>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page" aria-labelledby="cats">
        <h2 id="cats" className="text-xl font-bold">What are you craving?</h2>
        <div className="scrollbar-none mt-4 flex items-start gap-3 overflow-x-auto pb-2">
          {categories.isLoading && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 w-28 shrink-0 rounded-2xl" />)}
          {categories.isError && <p className="text-sm text-red-600">Couldn’t load categories. {categories.error.message}</p>}
          {categories.data?.map((c) => (
            <button key={c.id} type="button" onClick={() => setQuery(c.name.split(' ')[0])} className="group w-28 shrink-0 text-left">
              <SmartImage src={c.imageUrl} alt="" className="h-24 w-28 rounded-2xl ring-1 ring-ink-100" imgClassName="transition group-hover:scale-105" />
              <span className="mt-2 block text-sm font-semibold text-ink-800">{c.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section id="restaurants" className="container-page mt-12 scroll-mt-24" aria-labelledby="rest-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="rest-h" className="text-2xl font-extrabold tracking-tight">Restaurants in {city}</h2>
            <p className="text-sm text-ink-500">{restaurants.isSuccess ? `${visible.length} open for delivery` : 'Finding kitchens near you…'}</p>
          </div>
          <div className="flex gap-1 rounded-full bg-ink-100 p-1">
            {CITIES.map((c) => (
              <button key={c} type="button" onClick={() => setCity(c)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', c === city ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800')}>{c}</button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {restaurants.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <RestaurantCardSkeleton key={i} />)}</div>
          ) : restaurants.isError ? (
            <ErrorState title="Couldn’t load restaurants" error={restaurants.error} onRetry={() => restaurants.refetch()} />
          ) : visible.length === 0 ? (
            <EmptyState icon={Store} title="No matches" message={query ? `Nothing for “${query}” in ${city} yet. Try another dish or cuisine.` : `We’re not delivering in ${city} yet.`} action={query && <Button variant="outline" onClick={() => setQuery('')}>Clear search</Button>} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visible.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>
          )}
        </div>
      </section>
    </>
  );
}
