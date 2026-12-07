export default function StatTile({ label, value, hint, icon: Icon }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink-500">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-ink-400" aria-hidden />}
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-ink-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}
