import { Link } from 'react-router-dom';
import { Bike, Clock, LayoutDashboard, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert, Badge, Button, Card } from '../../components/ui';

const statusTone = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', SUSPENDED: 'danger' };

/**
 * Landing page for vendors, riders and admins after sign-in. Shows the real
 * account and approval status from the API; the full dashboards arrive in
 * Phases 4 (vendor), 5 (rider) and 6 (admin).
 */
export default function RoleHomePage({ role }) {
  const { user } = useAuth();
  const cfg = {
    VENDOR: { icon: Store, title: user.restaurant?.name, status: user.restaurant?.status, phase: 4, next: 'menu management, incoming orders and sales reports' },
    RIDER: { icon: Bike, title: `${user.firstName} ${user.lastName}`, status: user.rider?.status, phase: 5, next: 'going online, delivery requests, navigation and earnings' },
    ADMIN: { icon: ShieldCheck, title: 'Platform administration', status: null, phase: 6, next: 'platform stats, approvals, promotions, fees, payments and reports' },
  }[role];
  const Icon = cfg.icon;
  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white"><Icon className="h-7 w-7" aria-hidden /></div>
        <div>
          <p className="text-sm text-ink-500">Welcome, {user.firstName}</p>
          <h1 className="text-3xl font-extrabold tracking-tight">{cfg.title}</h1>
        </div>
        {cfg.status && <Badge tone={statusTone[cfg.status]} className="ml-auto">{cfg.status === 'PENDING' ? 'Awaiting approval' : cfg.status.toLowerCase()}</Badge>}
      </div>

      {cfg.status === 'PENDING' && (
        <Alert tone="info" className="mt-6">
          <strong>Your application is being reviewed.</strong> Our team usually approves new {role === 'VENDOR' ? 'restaurants' : 'riders'} within one business day. You’ll get a notification when it’s done.
        </Alert>
      )}
      {(cfg.status === 'SUSPENDED' || cfg.status === 'REJECTED') && <Alert className="mt-6">This account is {cfg.status.toLowerCase()}. Contact support for help.</Alert>}

      <Card className="mt-8 flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink-100 text-ink-600"><LayoutDashboard className="h-6 w-6" aria-hidden /></div>
        <div className="flex-1">
          <p className="font-bold">Your dashboard is being built</p>
          <p className="text-sm text-ink-500">Phase {cfg.phase} adds {cfg.next}. Your account is ready for it.</p>
        </div>
        <Link to="/account"><Button variant="outline"><Clock className="h-4 w-4" aria-hidden />Manage account</Button></Link>
      </Card>
    </div>
  );
}
