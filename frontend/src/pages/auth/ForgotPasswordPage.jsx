import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MailCheck } from 'lucide-react';
import { api, toApiError } from '../../lib/api';
import { useForm } from '../../hooks/useForm';
import { Alert, Button, Input } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(null);
  const form = useForm({ email: '' });
  const onSubmit = form.submit(async (v) => {
    try { setSent((await api.post('/auth/forgot-password', v)).data.data.message); } catch (e) { throw toApiError(e); }
  });
  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your account email and we’ll send you a link to choose a new one.">
      {sent ? (
        <div className="rounded-2xl bg-leaf-50 p-6 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-leaf-500" />
          <p className="mt-3 font-semibold">Check your inbox</p>
          <p className="mt-1 text-sm text-ink-600">{sent} The link expires in 30 minutes.</p>
          {import.meta.env.DEV && <p className="mt-3 text-xs text-ink-500">Development: emails aren’t sent. The link is printed in the API terminal.</p>}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Alert>{form.error}</Alert>
          <Input label="Email" type="email" autoComplete="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
          <Button type="submit" size="lg" className="w-full" loading={form.submitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-ink-500"><Link to="/login" className="font-semibold text-brand-600 hover:underline">Back to sign in</Link></p>
    </AuthShell>
  );
}
