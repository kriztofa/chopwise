const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** Amounts from the API are integers in kobo. */
export const formatNaira = (kobo) => naira.format((kobo ?? 0) / 100);
export const cn = (...parts) => parts.filter(Boolean).join(' ');

/** Uploaded images are served by the API (`/uploads/...`); other URLs pass through. */
export const assetUrl = (src) => (src?.startsWith('/uploads/') ? `${import.meta.env.VITE_API_URL ?? ''}${src}` : src);
export const toKobo = (naira) => Math.round(Number(naira) * 100);
