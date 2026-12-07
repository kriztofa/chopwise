import { Link } from 'react-router-dom';
import { cn } from '../../lib/format';

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('h-9 w-9', className)} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#E8492A" />
      <path d="M14 30h36a18 18 0 0 1-36 0Z" fill="#FFF8F1" />
      <path d="M10 30h44" stroke="#FFF8F1" strokeWidth="4" strokeLinecap="round" />
      <path d="M25 22c-2-3 2-5 0-8M33 22c-2-3 2-5 0-8M41 22c-2-3 2-5 0-8" stroke="#FFC94A" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function Logo({ light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Chopwise home">
      <LogoMark />
      <span className={cn('text-xl font-extrabold tracking-tight', light ? 'text-white' : 'text-ink-900')}>
        chop<span className="text-brand-500">wise</span>
      </span>
    </Link>
  );
}
