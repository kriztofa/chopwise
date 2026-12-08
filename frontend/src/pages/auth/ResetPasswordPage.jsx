import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useForm } from '../../hooks/useForm';
import { Alert, Button, PasswordInput } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const form = useForm({ password: '', confirm: '' });
  const onSubmit = form.submit(async (v) => {
    if (v.password !== v.confirm) { const e = new Error('Please fix the highlighted fields.'); e.fieldErrors = { confirm: 'Passwords don’t match' }; throw e; }
    try { await api.post('/auth/reset-password', { token, password: v.password }); } catch (e) {
      const err = toApiError(e);
      // A malformed token fails validation on a field this form doesn't show: report it as a bad link.
      if (err.fieldErrors?.token) { const bad = new Error('This reset link is invalid or has expired. Request a new one.'); throw bad; }
      throw err;
    }
    setDone(true);
  });
  if (!token) return <AuthShell title="Reset link missing" subtitle="Open the link from your email again, or request a new one."><Link to="/forgot-password"><Button className="w-full">Request a new link</Button></Link></AuthShell>;
  return (
    <AuthShell title="Choose a new password" subtitle="You’ll be signed out on every device, then you can sign in with the new password.">
      {done ? (
        <div className="rounded-2xl bg-leaf-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-leaf-500" />
          <p className="mt-3 font-semibold">Password updated</p>
          <Link to="/login"><Button className="mt-4 w-full">Sign in</Button></Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Alert>{form.error}</Alert>
          <PasswordInput label="New password" autoComplete="new-password" hint="At least 8 characters, with letters and numbers" {...form.bind('password')} />
          <PasswordInput label="Confirm new password" autoComplete="new-password" {...form.bind('confirm')} />
          <Button type="submit" size="lg" className="w-full" loading={form.submitting}>Update password</Button>
          {form.error && /expired|invalid|used/i.test(form.error) && <p className="text-center text-sm"><Link to="/forgot-password" className="font-semibold text-brand-600">Request a new link</Link></p>}
        </form>
      )}
    </AuthShell>
  );
}
