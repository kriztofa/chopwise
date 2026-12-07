import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { assetUrl, cn } from '../../lib/format';

// Image with a lazy load, a shimmer while loading, and a branded fallback if the URL fails.
export default function SmartImage({ src, alt, className, imgClassName }) {
  const [state, setState] = useState(src ? 'loading' : 'error');
  // Reset when the source changes (e.g. right after an upload), during render rather than in an effect.
  const [shown, setShown] = useState(src);
  if (shown !== src) { setShown(src); setState(src ? 'loading' : 'error'); }
  return (
    <div className={cn('relative overflow-hidden bg-gradient-to-br from-brand-100 via-saffron-100 to-brand-50', className)}>
      {state === 'loading' && <div className="absolute inset-0 animate-pulse bg-ink-100/60" aria-hidden />}
      {state === 'error' ? (
        <div className="absolute inset-0 grid place-items-center text-brand-400" role="img" aria-label={alt}>
          <UtensilsCrossed className="h-8 w-8" aria-hidden />
        </div>
      ) : (
        <img
          src={assetUrl(src)}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setState('loaded')}
          onError={() => setState('error')}
          className={cn('h-full w-full object-cover transition-opacity duration-300', state === 'loaded' ? 'opacity-100' : 'opacity-0', imgClassName)}
        />
      )}
    </div>
  );
}
