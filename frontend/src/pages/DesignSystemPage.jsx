import { useState } from 'react';
import { Mail, ShoppingBag } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Rating, Skeleton, Spinner } from '../components/ui';

const swatches = [
  ['brand', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['ink', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['saffron', [100, 300, 400, 500]],
];

function Section({ title, children }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-ink-400">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  const [loading, setLoading] = useState(false);
  return (
    <div className="container-page py-12">
      <h1 className="text-4xl font-extrabold tracking-tight">Chopwise design system</h1>
      <p className="mt-2 text-ink-500">Reusable tokens and components shared by the customer, vendor, rider and admin apps.</p>

      <Section title="Colour">
        <div className="space-y-3">
          {swatches.map(([name, steps]) => (
            <div key={name} className="flex flex-wrap gap-2">
              {steps.map((s) => (
                <div key={s} className="w-20">
                  <div className="h-12 rounded-xl ring-1 ring-ink-100" style={{ background: `var(--color-${name}-${s})` }} />
                  <p className="mt-1 text-xs text-ink-500">{name}-{s}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <p className="text-5xl font-extrabold tracking-tight">Display 48 / ExtraBold</p>
        <p className="mt-2 text-2xl font-bold">Heading 24 / Bold</p>
        <p className="mt-2 text-base">Body 16 / Regular. Plus Jakarta Sans throughout.</p>
        <p className="mt-1 text-sm text-ink-500">Caption 14 / ink-500</p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="soft">Soft</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button size="sm">Small</Button>
          <Button size="lg"><ShoppingBag className="h-5 w-5" aria-hidden />Large with icon</Button>
          <Button loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500); }}>Click to load</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Inputs">
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <Input label="Email" placeholder="you@example.com" icon={Mail} hint="We’ll send your receipt here." />
          <Input label="Phone" placeholder="0803 000 0000" error="Enter a valid Nigerian phone number" />
        </div>
      </Section>

      <Section title="Badges & rating">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Neutral</Badge><Badge tone="brand">Promo</Badge><Badge tone="success">Delivered</Badge>
          <Badge tone="warning">Preparing</Badge><Badge tone="danger">Cancelled</Badge><Rating value={4.6} count={128} /><Rating count={0} />
        </div>
      </Section>

      <Section title="Cards & loading">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5"><p className="font-bold">Card</p><p className="text-sm text-ink-500">Default surface.</p></Card>
          <Card interactive className="p-5"><p className="font-bold">Interactive card</p><p className="text-sm text-ink-500">Lifts on hover.</p></Card>
          <Card className="space-y-2 p-5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-full" /></Card>
        </div>
        <Spinner label="Fetching menu" />
      </Section>

      <Section title="Empty & error states">
        <div className="grid gap-4 md:grid-cols-2">
          <EmptyState icon={ShoppingBag} title="Your cart is empty" message="Add something tasty to get started." action={<Button>Browse restaurants</Button>} />
          <ErrorState error={{ message: 'Can’t reach Chopwise right now.' }} onRetry={() => {}} />
        </div>
      </Section>
    </div>
  );
}
