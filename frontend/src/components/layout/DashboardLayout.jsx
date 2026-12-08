import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Spinner from '../ui/Spinner';
import { cn } from '../../lib/format';

/** Sidebar shell shared by the vendor, rider and admin areas. */
export default function DashboardLayout({ title, subtitle, nav, banner }) {
  return (
    <div className="container-page py-6 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="hidden px-3 pb-4 lg:block">
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-400">{subtitle}</p>
            <p className="mt-1 truncate font-extrabold">{title}</p>
          </div>
          <nav aria-label={`${subtitle} navigation`} className="scrollbar-none flex gap-1 overflow-x-auto lg:flex-col">
            {nav.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition', isActive ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100')}>
                <Icon className="h-4 w-4" aria-hidden />{label}
                {badge > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-white">{badge}</span>}
              </NavLink>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          {banner}
          <Suspense fallback={<Spinner label="Loading" />}><Outlet /></Suspense>
        </div>
      </div>
    </div>
  );
}
