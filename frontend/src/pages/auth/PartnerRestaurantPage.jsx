import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Phone, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useForm } from '../../hooks/useForm';
import { Alert, Button, Input } from '../../components/ui';
import AuthShell from '../../features/auth/AuthShell';
import PersonFields from '../../features/auth/PersonFields';
import LocationFields from '../../features/auth/LocationFields';
import { cn } from '../../lib/format';

const CUISINES = ['Nigerian', 'Rice', 'Soups', 'Swallow', 'Grills', 'Suya', 'Shawarma', 'Pizza', 'Burgers', 'Chicken', 'Seafood', 'Healthy', 'Bakery', 'Desserts', 'Drinks', 'Chinese', 'Indian', 'Continental'];
const PERSON_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'password'];

export default function PartnerRestaurantPage() {
  const { registerVendor } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const form = useForm({
    firstName: '', lastName: '', email: '', phone: '', password: '',
    restaurant: { name: '', description: '', phone: '', street: '', area: '', city: '', state: '', latitude: '', longitude: '', cuisineTags: [] },
  });
  const tags = form.values.restaurant.cuisineTags;
  const toggleTag = (t) => form.set('restaurant.cuisineTags', tags.includes(t) ? tags.filter((x) => x !== t) : tags.length < 8 ? [...tags, t] : tags);

  const onSubmit = form.submit(async (values) => {
    try {
      await registerVendor(values);
      navigate('/vendor', { replace: true });
    } catch (e) {
      // Send the user back to step 1 if the problem is with their personal details.
      if (Object.keys(e.fieldErrors ?? {}).some((f) => PERSON_FIELDS.includes(f)) || e.status === 409) setStep(1);
      throw e;
    }
  });

  return (
    <AuthShell
      title="Grow with Chopwise"
      subtitle="List your restaurant and reach thousands of hungry customers nearby."
      image="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1200&q=70"
      aside={<ul className="space-y-1 text-sm font-medium text-ink-800"><li>✓ Your own dashboard for orders and menu</li><li>✓ Riders pick up from your door</li><li>✓ Daily and monthly sales reports</li></ul>}
    >
      <ol className="mb-6 flex gap-2 text-xs font-semibold" aria-label="Steps">
        {['Your details', 'Your restaurant'].map((label, i) => (
          <li key={label} className={cn('flex-1 rounded-full px-3 py-2 text-center', step === i + 1 ? 'bg-ink-900 text-white' : step > i + 1 ? 'bg-leaf-50 text-leaf-500' : 'bg-ink-100 text-ink-500')}>{i + 1}. {label}</li>
        ))}
      </ol>
      <form onSubmit={step === 1 ? (e) => { e.preventDefault(); setStep(2); } : onSubmit} className="space-y-5" noValidate>
        <Alert>{form.error}</Alert>
        {step === 1 ? (
          <>
            <PersonFields form={form} />
            <Button type="submit" size="lg" className="w-full">Continue</Button>
          </>
        ) : (
          <>
            <Input label="Restaurant name" icon={Store} placeholder="e.g. Mama Put Kitchen" {...form.bind('restaurant.name')} />
            <Input label="Restaurant phone" type="tel" icon={Phone} placeholder="0803 123 4567" {...form.bind('restaurant.phone')} />
            <div>
              <label htmlFor="desc" className="mb-1.5 block text-sm font-medium text-ink-700">Short description <span className="text-ink-400">(optional)</span></label>
              <textarea id="desc" rows={3} maxLength={1000} className="w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-[15px] focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" placeholder="What makes your food special?" value={form.values.restaurant.description} onChange={(e) => form.set('restaurant.description', e.target.value)} />
            </div>
            <LocationFields form={form} prefix="restaurant." />
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink-700">Cuisines <span className="text-ink-400">(up to 8)</span></legend>
              <div className="flex flex-wrap gap-2">
                {CUISINES.map((t) => (
                  <button key={t} type="button" onClick={() => toggleTag(t)} aria-pressed={tags.includes(t)} className={cn('rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition', tags.includes(t) ? 'bg-brand-500 text-white ring-brand-500' : 'bg-white text-ink-700 ring-ink-200 hover:ring-ink-300')}>{t}</button>
                ))}
              </div>
            </fieldset>
            <div className="flex gap-3">
              <Button variant="outline" size="lg" onClick={() => setStep(1)}>Back</Button>
              <Button type="submit" size="lg" className="flex-1" loading={form.submitting}>Submit for review</Button>
            </div>
            <p className="text-xs text-ink-400">Our team reviews new restaurants, usually within one business day. You can set up your menu while you wait.</p>
          </>
        )}
      </form>
      <p className="mt-6 text-center text-sm text-ink-500">Already a partner? <Link to="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}
