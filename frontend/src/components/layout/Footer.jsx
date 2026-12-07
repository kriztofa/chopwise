import Logo from './Logo';
export default function Footer() {
  return (
    <footer className="mt-24 bg-ink-900 text-ink-300">
      <div className="container-page flex flex-col gap-6 py-12 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo light />
          <p className="mt-3 max-w-xs text-sm">Food from the places you love, delivered fast across Lagos and Abuja.</p>
        </div>
        <p className="text-sm">© {new Date().getFullYear()} Chopwise. Development build.</p>
      </div>
    </footer>
  );
}
