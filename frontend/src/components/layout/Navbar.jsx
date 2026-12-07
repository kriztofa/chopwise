import { NavLink } from 'react-router-dom';
import Logo from './Logo';
import { cn } from '../../lib/format';

const link = ({ isActive }) => cn('whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition sm:px-4', isActive ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100');

export default function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100/80 bg-cream/85 backdrop-blur-lg">
      <nav className="container-page flex h-16 items-center justify-between gap-4" aria-label="Main">
        <Logo />
        <div className="flex items-center gap-1">
          <NavLink to="/" end className={link}>Explore</NavLink>
          <NavLink to="/design" className={link}>Design system</NavLink>
        </div>
      </nav>
    </header>
  );
}
