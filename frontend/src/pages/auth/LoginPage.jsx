import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { homeFor, useAuth } from '../../context/AuthContext';
import { useForm } from '../../hooks/useForm';
import { Alert, Button, Input, PasswordInput } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const form = useForm({ email: '', password: '' });

  const onSubmit = form.submit(async (values) => {
    const user = await login(values);
    const next = params.get('next');
    navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : homeFor(user.role), { replace: true });
  });

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to order, track deliveries or manage your kitchen."
      image="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=70"
      aside={<p className="text-sm font-semibold text-ink-800">One account for customers, restaurants and riders. We’ll take you to the right place.</p>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Alert>{form.error}</Alert>
        <Input label="Email" type="email" autoComplete="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
        <PasswordInput label="Password" autoComplete="current-password" placeholder="Your password" {...form.bind('password')} />
        <div className="-mt-1 text-right"><Link to="/forgot-password" className="text-sm font-semibold text-brand-600 hover:underline">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full" loading={form.submitting}>Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">
        New to Chopwise? <Link to="/register" className="font-semibold text-brand-600 hover:underline">Create an account</Link>
      </p>
      <p className="mt-2 text-center text-sm text-ink-500">
        Own a restaurant? <Link to="/partner/restaurant" className="font-semibold text-ink-800 hover:underline">Partner with us</Link> · Want to ride? <Link to="/partner/rider" className="font-semibold text-ink-800 hover:underline">Join as a rider</Link>
      </p>
    </AuthShell>
  );
}
