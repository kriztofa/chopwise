import { useState } from 'react';
import { Phone, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useForm } from '../../hooks/useForm';
import { api } from '../../lib/api';
import { Alert, Badge, Button, Card, Input } from '../../components/ui';

const roleLabel = { CUSTOMER: 'Customer', VENDOR: 'Restaurant partner', RIDER: 'Rider', ADMIN: 'Administrator' };

export default function ProfileSection() {
  const { user, setUser } = useAuth();
  const [saved, setSaved] = useState(false);
  const form = useForm({ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' });
  const onSubmit = form.submit(async (values) => {
    setSaved(false);
    const { data } = await api.patch('/me', values);
    setUser(data.data);
    setSaved(true);
  });
  return (
    <Card className="p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-xl font-extrabold text-brand-600">{user.firstName[0]}{user.lastName[0]}</div>
        <div>
          <p className="text-lg font-bold">{user.firstName} {user.lastName}</p>
          <Badge tone="brand">{roleLabel[user.role]}</Badge>
        </div>
      </div>
      <form onSubmit={onSubmit} className="mt-8 max-w-xl space-y-4" noValidate>
        <Alert>{form.error}</Alert>
        {saved && <Alert tone="success">Profile saved.</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" icon={User} {...form.bind('firstName')} />
          <Input label="Last name" {...form.bind('lastName')} />
        </div>
        <Input label="Phone number" type="tel" icon={Phone} {...form.bind('phone')} />
        <Input label="Email" value={user.email} disabled hint="Contact support to change your email." />
        <Button type="submit" loading={form.submitting}>Save changes</Button>
      </form>
    </Card>
  );
}
