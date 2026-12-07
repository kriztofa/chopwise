import { LogoMark } from '../../components/layout/Logo';
import { SmartImage } from '../../components/ui';

/** Split layout for sign-in and sign-up screens. */
export default function AuthShell({ title, subtitle, children, image, aside }) {
  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-md">
        <LogoMark className="h-11 w-11" />
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-ink-500">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
      <div className="relative hidden lg:block">
        <SmartImage src={image} alt="" className="h-full min-h-[560px] rounded-[2rem]" />
        {aside && <div className="absolute inset-x-6 bottom-6 rounded-2xl bg-white/90 p-5 shadow-[var(--shadow-lift)] backdrop-blur">{aside}</div>}
      </div>
    </div>
  );
}
