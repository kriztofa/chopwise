import { Link } from 'react-router-dom';
import { Button } from '../components/ui';
export default function NotFoundPage() {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center text-center">
      <div>
        <p className="text-7xl font-extrabold text-brand-500">404</p>
        <h1 className="mt-3 text-2xl font-bold">This plate is empty</h1>
        <p className="mt-2 text-ink-500">The page you’re looking for doesn’t exist or has moved.</p>
        <Link to="/"><Button className="mt-6">Back to restaurants</Button></Link>
      </div>
    </div>
  );
}
