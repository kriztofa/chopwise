import { Mail, Phone, User } from 'lucide-react';
import { Input, PasswordInput } from '../../components/ui';

export default function PersonFields({ form }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="First name" autoComplete="given-name" icon={User} {...form.bind('firstName')} />
        <Input label="Last name" autoComplete="family-name" {...form.bind('lastName')} />
      </div>
      <Input label="Email" type="email" autoComplete="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      <Input label="Phone number" type="tel" autoComplete="tel" icon={Phone} placeholder="0803 123 4567" {...form.bind('phone')} />
      <PasswordInput label="Password" autoComplete="new-password" placeholder="At least 8 characters" hint="Use 8+ characters with a letter and a number." {...form.bind('password')} />
    </div>
  );
}
