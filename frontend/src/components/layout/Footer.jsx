import { Link } from 'react-router-dom';
import Logo from './Logo';
export default function Footer() {
  return (
    <footer className="mt-24 bg-ink-900 text-ink-300">
      <div className="container-page grid gap-8 py-12 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-3 max-w-xs text-sm">Food from the places you love, delivered fast across Lagos and Abuja.</p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-bold text-white">Partners</p>
          <Link to="/partner/restaurant" className="block hover:text-white">Add your restaurant</Link>
          <Link to="/partner/rider" className="block hover:text-white">Become a rider</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-bold text-white">Chopwise</p>
          <Link to="/design" className="block hover:text-white">Design system</Link>
          <p>© {new Date().getFullYear()} Chopwise</p>
        </div>
      </div>
    </footer>
  );
}
