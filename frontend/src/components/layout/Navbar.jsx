import { Link, NavLink } from 'react-router-dom';
import { Bell, Search, ShoppingBag } from 'lucide-react';
import Logo from './Logo';
import UserMenu from './UserMenu';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../hooks/useCart';
import { useUnreadCount } from '../../hooks/useNotifications';
import { Button } from '../ui';
import { cn } from '../../lib/format';

const link = ({ isActive }) => cn('whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition sm:px-4', isActive ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100');
const iconBtn = 'relative grid h-10 w-10 place-items-center rounded-full text-ink-700 transition hover:bg-ink-100';
const dot = 'absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white ring-2 ring-cream';

export default function Navbar() {
  const { status, user } = useAuth();
  const { cart } = useCart();
  const unread = useUnreadCount();
  const isCustomer = user?.role === 'CUSTOMER';
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100/80 bg-cream/85 backdrop-blur-lg">
      <nav className="container-page flex h-16 items-center justify-between gap-3" aria-label="Main">
        <Logo />
        <div className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/" end className={(s) => cn(link(s), 'hidden md:block')}>Explore</NavLink>
          {isCustomer && <NavLink to="/orders" className={(s) => cn(link(s), 'hidden md:block')}>Orders</NavLink>}
          <Link to="/search" className={iconBtn} aria-label="Search"><Search className="h-5 w-5" /></Link>
          {status === 'authenticated' && (
            <Link to="/account?tab=notifications" className={iconBtn} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
              <Bell className="h-5 w-5" />{unread > 0 && <span className={dot}>{unread > 9 ? '9+' : unread}</span>}
            </Link>
          )}
          {(isCustomer || status === 'anonymous') && (
            <Link to="/cart" className={iconBtn} aria-label={`Cart${cart?.itemCount ? `, ${cart.itemCount} items` : ''}`}>
              <ShoppingBag className="h-5 w-5" />{cart?.itemCount > 0 && <span className={dot}>{cart.itemCount}</span>}
            </Link>
          )}
          {status === 'authenticated' && <UserMenu />}
          {status === 'anonymous' && (
            <>
              <Link to="/login" className="hidden sm:block"><Button variant="ghost" size="sm">Sign in</Button></Link>
              <Link to="/register"><Button size="sm">Sign up</Button></Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
