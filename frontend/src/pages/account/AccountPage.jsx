import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, KeyRound, MapPin, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Alert } from '../../components/ui';
import { cn } from '../../lib/format';
import ProfileSection from './ProfileSection';
import AddressesSection from './AddressesSection';
import SecuritySection from './SecuritySection';
import NotificationsSection from './NotificationsSection';

export default function AccountPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tabs = [
    ['profile', 'Profile', UserRound],
    ...(user.role === 'CUSTOMER' ? [['addresses', 'Addresses', MapPin]] : []),
    ['security', 'Security', KeyRound],
    ['notifications', 'Notifications', Bell],
  ];
  const [tab, setTab] = useState(params.get('tab') && tabs.some((t) => t[0] === params.get('tab')) ? params.get('tab') : 'profile');
  const choose = (t) => { setTab(t); setParams({ tab: t }, { replace: true }); };

  return (
    <div className="container-page py-10">
      {params.get('welcome') && <Alert tone="success" className="mb-6">Welcome to Chopwise, {user.firstName}! Add a delivery address so we know where to bring your food.</Alert>}
      <h1 className="text-3xl font-extrabold tracking-tight">Your account</h1>
      <p className="mt-1 text-ink-500">{user.email}</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Account sections" className="scrollbar-none flex gap-1 overflow-x-auto lg:flex-col">
          {tabs.map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => choose(key)} aria-current={tab === key ? 'page' : undefined}
              className={cn('flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition', tab === key ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100')}>
              <Icon className="h-4 w-4" aria-hidden />{label}
            </button>
          ))}
        </nav>
        <div>
          {tab === 'profile' && <ProfileSection />}
          {tab === 'addresses' && <AddressesSection />}
          {tab === 'security' && <SecuritySection />}
          {tab === 'notifications' && <NotificationsSection />}
        </div>
      </div>
    </div>
  );
}
