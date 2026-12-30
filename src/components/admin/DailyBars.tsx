"use client";

import { useState } from "react";

type Day = { day: string; n: number };

/** A round axis maximum at or above the data's peak (1, 2, 5 × 10ⁿ). */
function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const label = (day: string, long = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", long ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Counts per day as thin bars: one series, so no legend; hover shows the day and its count,
 * and the same numbers are available as a table underneath.
 */
export function DailyBars({ data, noun }: { data: Day[]; noun: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.n)));
  const word = (n: number) => (n === 1 ? noun[0] : noun[1]);
  const h = hover === null ? null : data[hover];
  return (
    <div>
      <div className="relative flex gap-2">
        {/* y axis: top and zero only, recessive */}
        <div className="flex h-36 w-7 shrink-0 flex-col justify-between text-right text-[10.5px] tabular-nums text-ink-3" aria-hidden>
          <span className="-translate-y-1/2">{max}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative h-36 min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-[var(--chart-grid)]" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--chart-grid)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-[var(--chart-axis)]" />
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)} role="img" aria-label={`${data.reduce((a, d) => a + d.n, 0)} ${noun[1]} over ${data.length} days; see the table below for each day.`}>
            {data.map((d, i) => (
              <div key={d.day} className="relative flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setHover(i)}>
                {hover === i && <div className="absolute inset-0 rounded-sm bg-[var(--chart-band)]" />}
                <div
                  className="relative w-full rounded-t-[4px] bg-[var(--series-1)]"
                  style={{ height: d.n ? `max(2px, ${(d.n / max) * 100}%)` : 0, opacity: hover === null || hover === i ? 1 : 0.55 }}
                />
              </div>
            ))}
          </div>
          {h && hover !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-line bg-panel px-2 py-1 text-[11.5px] shadow-lg"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
            >
              <span className="text-ink-3">{label(h.day, true)}</span> <span className="font-semibold tabular-nums text-ink">{h.n}</span> <span className="text-ink-2">{word(h.n)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="ml-9 mt-1.5 flex justify-between text-[10.5px] text-ink-3" aria-hidden>
        <span>{data[0] && label(data[0].day)}</span>
        <span>{data[Math.floor(data.length / 2)] && label(data[Math.floor(data.length / 2)].day)}</span>
        <span>{data.at(-1) && label(data.at(-1)!.day)}</span>
      </div>
      <details className="mt-2 text-[12px] text-ink-3">
        <summary className="cursor-pointer select-none hover:text-ink">Show as a table</summary>
        <table className="mt-2 w-full max-w-xs text-[12px]">
          <thead>
            <tr className="text-left text-ink-3">
              <th className="py-0.5 font-medium">Day</th>
              <th className="py-0.5 text-right font-medium">{noun[1][0].toUpperCase() + noun[1].slice(1)}</th>
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.day} className="border-t border-line text-ink-2">
                <td className="py-0.5">{label(d.day, true)}</td>
                <td className="py-0.5 text-right tabular-nums text-ink">{d.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
