import { useMemo, useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { cn } from '../../lib/format';

/** Rounded "nice" axis maximum and ticks. */
function niceTicks(max, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 });

/**
 * Single-series column chart. Columns ≤24px with 4px rounded tops, a 2px gap,
 * hairline gridlines, a per-column hover tooltip and a table view toggle.
 * `data`: [{ label, value, tooltip? }]; `format(value)` for tooltip/table.
 */
export default function BarChart({ title, subtitle, data, format = (v) => v, height = 200, axisFormat }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = useMemo(() => niceTicks(max), [max]);
  const top = ticks.at(-1);
  const fmtAxis = axisFormat ?? ((v) => (v >= 10000 ? compact.format(v) : v.toLocaleString('en-NG')));
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <figure className="rounded-[var(--radius-card)] border border-ink-100 bg-white p-5">
      <figcaption className="flex items-start justify-between gap-3">
        <div><p className="font-bold text-ink-900">{title}</p>{subtitle && <p className="text-sm text-ink-500">{subtitle}</p>}</div>
        <button type="button" onClick={() => setAsTable((t) => !t)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-100" aria-label={asTable ? 'Show chart' : 'Show table'}>
          {asTable ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
        </button>
      </figcaption>

      {asTable ? (
        <div className="mt-4 max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-500"><th className="py-1 font-medium">Period</th><th className="py-1 text-right font-medium">Value</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.label} className="border-t border-ink-100"><td className="py-1.5">{d.label}</td><td className="py-1.5 text-right tabular-nums">{format(d.value)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <div className="relative flex flex-col justify-between text-right text-[11px] tabular-nums text-ink-400" style={{ height }} aria-hidden>
            {[...ticks].reverse().map((t) => <span key={t} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">{fmtAxis(t)}</span>)}
          </div>
          <div className="relative flex-1">
            <div className="absolute inset-0 flex flex-col justify-between" style={{ height }} aria-hidden>
              {ticks.map((t) => <div key={t} className="h-px bg-ink-100" />)}
            </div>
            <div className="relative flex items-end gap-[2px]" style={{ height }} role="img" aria-label={`${title}: column chart with ${data.length} periods`}>
              {data.map((d, i) => (
                <div key={d.label} className="relative flex h-full flex-1 items-end justify-center"
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
                  <div className={cn('w-full max-w-6 rounded-t-[4px] transition-colors', hover === i ? 'bg-brand-600' : 'bg-brand-500')}
                    style={{ height: d.value > 0 ? `max(2px, ${(d.value / top) * 100}%)` : 0 }} />
                  {hover === i && (
                    <div className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-ink-900 px-2.5 py-1.5 text-xs text-white shadow-lg">
                      <p className="font-semibold">{d.label}</p><p className="tabular-nums">{d.tooltip ?? format(d.value)}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-[2px] text-[11px] text-ink-400" aria-hidden>
              {data.map((d, i) => <span key={d.label} className="flex flex-1 justify-center whitespace-nowrap">{i % labelEvery === 0 ? d.short ?? d.label : ''}</span>)}
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}
