import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Receipt, UserRound } from 'lucide-react';
import { homeFor, useAuth } from '../../context/AuthContext';

export default function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-100';
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 ring-1 ring-ink-200 transition hover:bg-white">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-500 text-sm font-bold text-white">{user.firstName[0]}</span>
        <span className="hidden text-sm font-semibold sm:block">{user.firstName}</span>
        <ChevronDown className="h-4 w-4 text-ink-400" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 rounded-2xl bg-white p-1.5 shadow-[var(--shadow-lift)] ring-1 ring-ink-100">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-bold">{user.firstName} {user.lastName}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-ink-100" />
          {user.role !== 'CUSTOMER' && (
            <Link role="menuitem" to={homeFor(user.role)} className={item} onClick={() => setOpen(false)}><LayoutDashboard className="h-4 w-4" />Dashboard</Link>
          )}
          {user.role === 'CUSTOMER' && (
            <Link role="menuitem" to="/orders" className={item} onClick={() => setOpen(false)}><Receipt className="h-4 w-4" />Orders</Link>
          )}
          <Link role="menuitem" to="/account" className={item} onClick={() => setOpen(false)}><UserRound className="h-4 w-4" />Account</Link>
          <button role="menuitem" type="button" className={item} onClick={async () => { setOpen(false); await logout(); navigate('/'); }}><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      )}
    </div>
  );
}
