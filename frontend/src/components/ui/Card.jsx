import { cn } from '../../lib/format';
export default function Card({ as: Tag = 'div', className, interactive, ...props }) {
  return (
    <Tag
      className={cn(
        'rounded-[var(--radius-card)] border border-ink-100 bg-white shadow-[var(--shadow-card)]',
        interactive && 'transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]',
        className,
      )}
      {...props}
    />
  );
}
