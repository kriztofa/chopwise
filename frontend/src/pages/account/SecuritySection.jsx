import { useState } from 'react';
import { api } from '../../lib/api';
import { useForm } from '../../hooks/useForm';
import { useAuth } from '../../context/AuthContext';
import { Alert, Button, Card, PasswordInput } from '../../components/ui';

export default function SecuritySection() {
  const { logout } = useAuth();
  const [done, setDone] = useState(false);
  const form = useForm({ currentPassword: '', newPassword: '' });
  const onSubmit = form.submit(async (values) => {
    setDone(false);
    await api.post('/me/password', values);
    form.setValues({ currentPassword: '', newPassword: '' });
    setDone(true);
  });
  return (
    <div className="space-y-6">
      <Card className="p-6 sm:p-8">
        <h2 className="text-lg font-bold">Change password</h2>
        <p className="mt-1 text-sm text-ink-500">Changing your password signs you out on every other device.</p>
        <form onSubmit={onSubmit} className="mt-6 max-w-md space-y-4" noValidate>
          <Alert>{form.error}</Alert>
          {done && <Alert tone="success">Password updated. Other devices have been signed out.</Alert>}
          <PasswordInput label="Current password" autoComplete="current-password" {...form.bind('currentPassword')} />
          <PasswordInput label="New password" autoComplete="new-password" hint="8+ characters with a letter and a number." {...form.bind('newPassword')} />
          <Button type="submit" loading={form.submitting}>Update password</Button>
        </form>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
        <div>
          <h2 className="text-lg font-bold">Sign out</h2>
          <p className="text-sm text-ink-500">Sign out of Chopwise on this device.</p>
        </div>
        <Button variant="outline" onClick={logout}>Sign out</Button>
      </Card>
    </div>
  );
}
