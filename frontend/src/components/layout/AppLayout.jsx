import { Suspense } from 'react';
import Spinner from '../ui/Spinner';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
export default function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <Navbar />
      <main id="main" className="flex-1"><Suspense fallback={<Spinner label="Loading" />}><Outlet /></Suspense></main>
      <Footer />
    </div>
  );
}
