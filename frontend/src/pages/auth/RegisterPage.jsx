import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useForm } from '../../hooks/useForm';
import { Alert, Button } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';
import PersonFields from '../../features/auth/PersonFields';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const form = useForm({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const onSubmit = form.submit(async (values) => { await register(values); navigate('/account?welcome=1', { replace: true }); });

  return (
    <AuthShell
      title="Create your account"
      subtitle="Order from the best kitchens in Lagos and Abuja in a few taps."
      image="https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1200&q=70"
      aside={<p className="text-sm font-semibold text-ink-800">Tip: use code <span className="rounded bg-brand-50 px-1.5 py-0.5 text-brand-700">WELCOME10</span> on your first order.</p>}
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Alert>{form.error}</Alert>
        <PersonFields form={form} />
        <Button type="submit" size="lg" className="w-full" loading={form.submitting}>Create account</Button>
        <p className="text-center text-xs text-ink-400">By continuing you agree to Chopwise’s terms and privacy policy.</p>
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">Already have an account? <Link to="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}
