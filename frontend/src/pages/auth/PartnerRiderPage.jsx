import { Link, useNavigate } from 'react-router-dom';
import { Bike, Car, CreditCard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useForm } from '../../hooks/useForm';
import { Alert, Button, Input } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';
import PersonFields from '../../features/auth/PersonFields';
import { cn } from '../../lib/format';

const VEHICLES = [
  ['MOTORCYCLE', 'Motorcycle', Bike],
  ['BICYCLE', 'Bicycle', Bike],
  ['CAR', 'Car', Car],
];

export default function PartnerRiderPage() {
  const { registerRider } = useAuth();
  const navigate = useNavigate();
  const form = useForm({ firstName: '', lastName: '', email: '', phone: '', password: '', vehicleType: 'MOTORCYCLE', plateNumber: '' });
  const onSubmit = form.submit(async ({ plateNumber, ...v }) => {
    await registerRider({ ...v, ...(plateNumber ? { plateNumber } : {}) });
    navigate('/rider', { replace: true });
  });

  return (
    <AuthShell
      title="Ride with Chopwise"
      subtitle="Deliver on your own schedule and get paid for every trip."
      image="https://images.unsplash.com/photo-1526367790999-0150786686a2?auto=format&fit=crop&w=1200&q=70"
      aside={<p className="text-sm font-semibold text-ink-800">Riders keep 80% of every delivery fee. Go online whenever you’re ready.</p>}
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Alert>{form.error}</Alert>
        <PersonFields form={form} />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-700">Vehicle</legend>
          <div className="grid grid-cols-3 gap-2">
            {VEHICLES.map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={form.values.vehicleType === value} onClick={() => form.set('vehicleType', value)}
                className={cn('flex flex-col items-center gap-1 rounded-xl px-3 py-3 text-sm font-semibold ring-1 transition', form.values.vehicleType === value ? 'bg-brand-50 text-brand-700 ring-brand-400' : 'bg-white text-ink-700 ring-ink-200 hover:ring-ink-300')}>
                <Icon className="h-5 w-5" aria-hidden />{label}
              </button>
            ))}
          </div>
        </fieldset>
        {form.values.vehicleType !== 'BICYCLE' && <Input label="Plate number" icon={CreditCard} placeholder="e.g. LAG-123-AB" {...form.bind('plateNumber')} />}
        <Button type="submit" size="lg" className="w-full" loading={form.submitting}>Apply to ride</Button>
        <p className="text-xs text-ink-400">We’ll verify your details before you can accept deliveries.</p>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">Already riding with us? <Link to="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}
