import { useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { homeFor, useAuth } from '../../context/AuthContext';
import { Spinner } from '../../components/ui';

/** Gate a route tree by sign-in and (optionally) role. */
export default function ProtectedRoute({ roles }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Spinner label="Checking your session" />;
  if (status !== 'authenticated') return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

/**
 * For /login and /register: users who arrive already signed in are sent to their home.
 * Someone who signs in on the page itself is navigated by that page instead
 * (e.g. back to ?next=), so only the status at arrival counts.
 */
export function GuestOnly() {
  const { status, user } = useAuth();
  const arrival = useRef(null);
  if (status === 'loading') return <Spinner label="Checking your session" />;
  if (arrival.current === null) arrival.current = status;
  if (arrival.current === 'authenticated' && status === 'authenticated') return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}
