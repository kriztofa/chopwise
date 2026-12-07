import { Link, NavLink } from 'react-router-dom';
import Logo from './Logo';
import UserMenu from './UserMenu';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui';
import { cn } from '../../lib/format';

const link = ({ isActive }) => cn('whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition sm:px-4', isActive ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100');

export default function Navbar() {
  const { status } = useAuth();
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100/80 bg-cream/85 backdrop-blur-lg">
      <nav className="container-page flex h-16 items-center justify-between gap-4" aria-label="Main">
        <Logo />
        <div className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/" end className={(s) => cn(link(s), 'hidden sm:block')}>Explore</NavLink>
          {status === 'authenticated' && <UserMenu />}
          {status === 'anonymous' && (
            <>
              <NavLink to="/partner/restaurant" className={(s) => cn(link(s), 'hidden md:block')}>For restaurants</NavLink>
              <Link to="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
              <Link to="/register"><Button size="sm">Sign up</Button></Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
