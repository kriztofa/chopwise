import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MapPin, Search, Store } from 'lucide-react';
import { useCategories, useRestaurants } from '../hooks/useCatalog';
import { Button, EmptyState, ErrorState, SmartImage, Skeleton } from '../components/ui';
import RestaurantCard, { RestaurantCardSkeleton } from '../features/restaurants/RestaurantCard';
import FilterBar from '../features/restaurants/FilterBar';
import { cn } from '../lib/format';

const CITIES = ['Lagos', 'Abuja'];
const FILTER_KEYS = ['category', 'openNow', 'minRating', 'maxPrice', 'sort'];

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const city = params.get('city') || localStorage.getItem('cw_city') || 'Lagos';
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const [query, setQuery] = useState('');
  const categories = useCategories();
  const restaurants = useRestaurants({ city, ...filters, limit: 48 });

  const update = (next) => {
    const p = new URLSearchParams();
    Object.entries({ city, ...filters, ...next }).forEach(([k, v]) => v && p.set(k, v));
    setParams(p, { replace: true, preventScrollReset: true });
  };
  const setCity = (c) => { localStorage.setItem('cw_city', c); update({ city: c }); };
  const activeCategory = categories.data?.find((c) => c.slug === filters.category);
  const list = restaurants.data?.data ?? [];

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

            <form className="mt-8 flex max-w-xl flex-col gap-2 rounded-3xl bg-white p-2 shadow-[var(--shadow-lift)] ring-1 ring-ink-100 sm:flex-row" role="search"
              onSubmit={(e) => { e.preventDefault(); if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}&city=${city}`); else document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <label className="flex items-center gap-2 rounded-2xl bg-ink-50 px-3 sm:w-40">
                <MapPin className="h-4.5 w-4.5 shrink-0 text-brand-500" aria-hidden />
                <span className="sr-only">City</span>
                <select value={city} onChange={(e) => setCity(e.target.value)} className="h-12 w-full bg-transparent text-sm font-semibold focus:outline-none">
                  {CITIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="flex flex-1 items-center gap-2 px-3">
                <Search className="h-4.5 w-4.5 shrink-0 text-ink-400" aria-hidden />
                <span className="sr-only">Search restaurants or dishes</span>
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
            <button key={c.id} type="button" aria-pressed={filters.category === c.slug} onClick={() => update({ category: filters.category === c.slug ? '' : c.slug })} className="group w-28 shrink-0 text-left">
              <SmartImage src={c.imageUrl} alt="" className={cn('h-24 w-28 rounded-2xl ring-2 transition', filters.category === c.slug ? 'ring-brand-500' : 'ring-transparent')} imgClassName="transition group-hover:scale-105" />
              <span className={cn('mt-2 block text-sm font-semibold', filters.category === c.slug ? 'text-brand-600' : 'text-ink-800')}>{c.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section id="restaurants" className="container-page mt-10 scroll-mt-24" aria-labelledby="rest-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="rest-h" className="text-2xl font-extrabold tracking-tight">{activeCategory ? `${activeCategory.name} in ${city}` : `Restaurants in ${city}`}</h2>
            <p className="text-sm text-ink-500">{restaurants.isSuccess ? `${restaurants.data.meta.total} found · ${list.filter((r) => r.canOrder).length} open now` : 'Finding kitchens near you…'}</p>
          </div>
          <div className="flex gap-1 rounded-full bg-ink-100 p-1">
            {CITIES.map((c) => (
              <button key={c} type="button" onClick={() => setCity(c)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', c === city ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800')}>{c}</button>
            ))}
          </div>
        </div>
        <div className="mt-4"><FilterBar value={filters} onChange={update} /></div>

        <div className={cn('mt-6 transition-opacity', restaurants.isPlaceholderData && 'opacity-60')}>
          {restaurants.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <RestaurantCardSkeleton key={i} />)}</div>
          ) : restaurants.isError ? (
            <ErrorState title="Couldn’t load restaurants" error={restaurants.error} onRetry={() => restaurants.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState icon={Store} title="No restaurants match" message="Try removing a filter or switching city."
              action={<Button variant="outline" onClick={() => setParams({ city }, { replace: true })}>Clear filters</Button>} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}</div>
          )}
        </div>
      </section>
    </>
  );
}
