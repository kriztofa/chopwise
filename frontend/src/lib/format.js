const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** Amounts from the API are integers in kobo. */
export const formatNaira = (kobo) => naira.format((kobo ?? 0) / 100);
export const cn = (...parts) => parts.filter(Boolean).join(' ');
