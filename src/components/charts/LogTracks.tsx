"use client";

import { useMemo, useState } from "react";
import { Table2, ZoomOut } from "lucide-react";
import { useElementWidth } from "@/lib/hooks";
import { fmt } from "@/lib/format";
import { cn } from "@/components/ui/Panel";
import { familyOf, type CurveFamily, type LogCurve } from "@/lib/import/wellFiles";

/*
 * Well logs the way they are read on paper: depth runs down the page, one track per curve,
 * with the usual scales (gamma 0–150, resistivity on a log scale, neutron reversed).
 * Hover for values at a depth across every track; drag down a track to zoom into an interval.
 */

const COLOR: Record<CurveFamily, string> = {
  gamma: "var(--series-3)",
  resistivity: "var(--series-2)",
  density: "var(--series-8)",
  neutron: "var(--series-1)",
  sonic: "var(--series-7)",
  caliper: "var(--series-4)",
  sp: "var(--series-5)",
  pef: "var(--series-6)",
  other: "var(--series-7)",
};

type Scale = { min: number; max: number; log: boolean };

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return NaN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

/** Standard presentation scales, widened when the data falls outside them. */
function scaleOf(c: LogCurve): Scale {
  const f = familyOf(c.mnem, c.unit);
  const vals = c.values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  const lo = quantile(vals, 0.01);
  const hi = quantile(vals, 0.99);
  const u = c.unit.toUpperCase();
  if (f === "gamma") return { min: 0, max: hi > 150 ? Math.ceil(hi / 50) * 50 : 150, log: false };
  if (f === "resistivity" && lo > 0) {
    const a = Math.min(0.2, 10 ** Math.floor(Math.log10(lo)));
    const b = Math.max(2000, 10 ** Math.ceil(Math.log10(hi)));
    return { min: a, max: Math.min(b, a * 1e5), log: true };
  }
  if (f === "density" && !/K\/M3|KG/.test(u)) return { min: Math.min(1.95, lo), max: Math.max(2.95, hi), log: false };
  if (f === "neutron") {
    const pct = hi > 1.5;
    return pct ? { min: 45, max: -15, log: false } : { min: 0.45, max: -0.15, log: false };
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { min: 0, max: 1, log: false };
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.05;
  return { min: lo - pad, max: hi + pad, log: false };
}

function niceStep(span: number, target: number) {
  const raw = span / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

function lowerBound(a: number[], x: number) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const fmtScale = (v: number) => String(Number(v.toPrecision(3)));
const fmtVal = (v: number | null) => (v === null ? "—" : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(Math.abs(v) >= 1 ? 2 : 3));

export type LogMark = { md: number; label: string };

export function LogTracks({
  depth,
  curves,
  tops = [],
  shoes = [],
  height = 720,
}: {
  depth: number[];
  curves: LogCurve[];
  /** Formation tops, at measured depth. */
  tops?: LogMark[];
  shoes?: LogMark[];
  height?: number;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const full: [number, number] = [depth[0] ?? 0, depth[depth.length - 1] ?? 1];
  const [win, setWin] = useState<[number, number] | null>(null);
  const [hoverY, setHoverY] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ y0: number; y1: number } | null>(null);
  const [table, setTable] = useState(false);

  const [d0, d1] = win ?? full;
  const AXIS = 58;
  const HEAD = 48;
  const GAP = 6;
  const plotH = Math.max(120, height - HEAD);
  const n = Math.max(1, curves.length);
  const trackW = Math.max(40, (width - AXIS - GAP * (n - 1)) / n);
  const yOf = (d: number) => HEAD + ((d - d0) / Math.max(1e-6, d1 - d0)) * plotH;
  const dOf = (y: number) => d0 + ((y - HEAD) / plotH) * (d1 - d0);

  const scales = useMemo(() => curves.map(scaleOf), [curves]);
  const xOf = (s: Scale, v: number, x0: number) => {
    const t = s.log ? (Math.log10(Math.max(v, s.min)) - Math.log10(s.min)) / (Math.log10(s.max) - Math.log10(s.min)) : (v - s.min) / (s.max - s.min);
    return x0 + Math.min(1, Math.max(0, t)) * trackW;
  };

  const i0 = Math.max(0, lowerBound(depth, d0) - 1);
  const i1 = Math.min(depth.length, lowerBound(depth, d1) + 1);

  const paths = useMemo(() => {
    if (width === 0) return [];
    return curves.map((c, k) => {
      const s = scales[k];
      const x0 = AXIS + k * (trackW + GAP);
      let d = "";
      let pen = false;
      for (let i = i0; i < i1; i++) {
        const v = c.values[i];
        if (v === null) {
          pen = false;
          continue;
        }
        d += `${pen ? "L" : "M"}${xOf(s, v, x0).toFixed(1)},${yOf(depth[i]).toFixed(1)}`;
        pen = true;
      }
      return d;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curves, scales, width, d0, d1, trackW, i0, i1, depth]);

  const step = niceStep(d1 - d0, Math.max(4, plotH / 70));
  const ticks: number[] = [];
  for (let t = Math.ceil(d0 / step) * step; t <= d1; t += step) ticks.push(t);

  const hoverIdx = hoverY === null ? -1 : Math.min(depth.length - 1, Math.max(0, lowerBound(depth, dOf(hoverY))));
  const hoverD = hoverIdx >= 0 ? depth[hoverIdx] : null;

  const pointerY = (e: React.PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    return Math.min(HEAD + plotH, Math.max(HEAD, e.clientY - r.top));
  };

  const rows = useMemo(() => {
    if (!table) return [];
    const k = Math.max(1, Math.ceil((i1 - i0) / 200));
    const out: number[] = [];
    for (let i = i0; i < i1; i += k) out.push(i);
    return out;
  }, [table, i0, i1]);

  const inView = (m: LogMark) => m.md >= d0 && m.md <= d1;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
        <span className="num">
          {fmt(d0, 0)}–{fmt(d1, 0)} ft MD
        </span>
        <span>· drag down a track to zoom</span>
        <div className="ml-auto flex gap-1.5">
          {win && (
            <button type="button" onClick={() => setWin(null)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-ink-2 hover:bg-panel-2 hover:text-ink">
              <ZoomOut size={13} /> Full log
            </button>
          )}
          <button
            type="button"
            aria-pressed={table}
            onClick={() => setTable((v) => !v)}
            className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium hover:bg-panel-2 hover:text-ink", table ? "bg-panel-2 text-ink" : "text-ink-2")}
          >
            <Table2 size={13} /> Table
          </button>
        </div>
      </div>

      <div ref={ref} className="relative select-none" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`Well log with ${curves.map((c) => c.mnem).join(", ")} from ${fmt(d0, 0)} to ${fmt(d1, 0)} ft`}>
            {/* depth axis */}
            {ticks.map((t) => (
              <g key={t}>
                <text x={AXIS - 8} y={yOf(t) + 4} textAnchor="end" className="num fill-[var(--ink-3)] text-[10.5px]">
                  {fmt(t, 0)}
                </text>
              </g>
            ))}
            <text x={4} y={HEAD - 10} className="fill-[var(--ink-3)] text-[10.5px] font-medium">
              MD ft
            </text>

            {curves.map((c, k) => {
              const s = scales[k];
              const x0 = AXIS + k * (trackW + GAP);
              const color = COLOR[familyOf(c.mnem, c.unit)];
              const grid: number[] = [];
              if (s.log) for (let e = Math.ceil(Math.log10(s.min)); 10 ** e <= s.max; e++) grid.push(10 ** e);
              else for (let g = 1; g < 5; g++) grid.push(s.min + ((s.max - s.min) * g) / 5);
              return (
                <g key={c.mnem}>
                  {/* header: name, unit and scale ends, with the line it is drawn in */}
                  <text x={x0 + trackW / 2} y={14} textAnchor="middle" className="fill-[var(--ink)] text-[12px] font-semibold">
                    {c.mnem}
                    <tspan className="fill-[var(--ink-3)] text-[10.5px] font-normal"> {c.unit}</tspan>
                  </text>
                  <line x1={x0 + 4} x2={x0 + trackW - 4} y1={24} y2={24} stroke={color} strokeWidth={2} strokeLinecap="round" />
                  <text x={x0 + 2} y={HEAD - 10} className="num fill-[var(--ink-3)] text-[10px]">
                    {fmtScale(s.min)}
                  </text>
                  <text x={x0 + trackW - 2} y={HEAD - 10} textAnchor="end" className="num fill-[var(--ink-3)] text-[10px]">
                    {fmtScale(s.max)}
                    {s.log ? " log" : ""}
                  </text>
                  {/* track frame and grid */}
                  <rect x={x0} y={HEAD} width={trackW} height={plotH} className="fill-[var(--panel-2)] stroke-[var(--line)]" strokeWidth={1} rx={3} />
                  {grid.map((g) => (
                    <line key={g} x1={xOf(s, g, x0)} x2={xOf(s, g, x0)} y1={HEAD} y2={HEAD + plotH} className="stroke-[var(--line)]" strokeWidth={1} />
                  ))}
                  {ticks.map((t) => (
                    <line key={t} x1={x0} x2={x0 + trackW} y1={yOf(t)} y2={yOf(t)} className="stroke-[var(--line)]" strokeWidth={1} />
                  ))}
                  <clipPath id={`lt-clip-${k}`}>
                    <rect x={x0} y={HEAD} width={trackW} height={plotH} />
                  </clipPath>
                  <path d={paths[k]} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" clipPath={`url(#lt-clip-${k})`} />
                  {hoverIdx >= 0 && c.values[hoverIdx] !== null && (
                    <circle cx={xOf(s, c.values[hoverIdx]!, x0)} cy={yOf(depth[hoverIdx])} r={4} fill={color} stroke="var(--panel)" strokeWidth={2} />
                  )}
                </g>
              );
            })}

            {/* formation tops and casing shoes */}
            {tops.filter(inView).map((t) => (
              <g key={`t-${t.label}-${t.md}`}>
                <line x1={AXIS} x2={width} y1={yOf(t.md)} y2={yOf(t.md)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="5 4" opacity={0.7} />
                <text x={AXIS + 4} y={yOf(t.md) - 3} className="fill-[var(--ink-2)] text-[10.5px] font-medium" paintOrder="stroke" stroke="var(--panel-2)" strokeWidth={3}>
                  {t.label}
                </text>
              </g>
            ))}
            {shoes.filter(inView).map((s) => (
              <g key={`s-${s.label}-${s.md}`}>
                <path d={`M${AXIS - 2},${yOf(s.md)} l-7,-5 v10 z`} fill="var(--ink)" />
                <title>{`${s.label} shoe · ${fmt(s.md, 0)} ft MD`}</title>
              </g>
            ))}

            {/* crosshair and zoom band */}
            {hoverD !== null && !drag && <line x1={AXIS} x2={width} y1={yOf(hoverD)} y2={yOf(hoverD)} stroke="var(--ink)" strokeWidth={1} opacity={0.5} />}
            {drag && Math.abs(drag.y1 - drag.y0) > 2 && (
              <rect x={AXIS} width={width - AXIS} y={Math.min(drag.y0, drag.y1)} height={Math.abs(drag.y1 - drag.y0)} fill="var(--accent)" opacity={0.15} />
            )}
            <rect
              x={AXIS}
              y={HEAD}
              width={Math.max(0, width - AXIS)}
              height={plotH}
              fill="transparent"
              style={{ cursor: "ns-resize", touchAction: "none" }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const y = pointerY(e);
                setDrag({ y0: y, y1: y });
              }}
              onPointerMove={(e) => {
                const y = pointerY(e);
                setHoverY(y);
                if (drag) setDrag({ ...drag, y1: y });
              }}
              onPointerUp={() => {
                if (drag && Math.abs(drag.y1 - drag.y0) > 8) {
                  const a = dOf(Math.min(drag.y0, drag.y1));
                  const b = dOf(Math.max(drag.y0, drag.y1));
                  if (b - a > 5) setWin([a, b]);
                }
                setDrag(null);
              }}
              onPointerLeave={() => {
                if (!drag) setHoverY(null);
              }}
            />
          </svg>
        )}
        {hoverD !== null && !drag && hoverY !== null && (
          <div
            className="glass pointer-events-none absolute z-10 min-w-[150px] rounded-lg border border-line px-2.5 py-2 text-[11.5px] shadow-lg"
            style={{ left: Math.min(width - 170, AXIS + 10), top: Math.min(height - 40 - curves.length * 17, hoverY + 12) }}
          >
            <div className="num mb-1 font-semibold text-ink">{fmt(hoverD, 1)} ft MD</div>
            {curves.map((c) => (
              <div key={c.mnem} className="flex items-center gap-2">
                <span className="h-0.5 w-3 rounded" style={{ background: COLOR[familyOf(c.mnem, c.unit)] }} />
                <span className="text-ink-2">{c.mnem}</span>
                <span className="num ml-auto text-ink">
                  {fmtVal(c.values[hoverIdx])} <span className="text-ink-3">{c.unit}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {table && (
        <div className="scroll-thin max-h-[360px] overflow-auto rounded-lg border border-line">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-panel-2 text-ink-3">
              <tr>
                <th className="px-2.5 py-1.5 text-right font-medium">MD (ft)</th>
                {curves.map((c) => (
                  <th key={c.mnem} className="px-2.5 py-1.5 text-right font-medium" title={c.desc}>
                    {c.mnem} ({c.unit || "—"})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i} className="border-t border-line">
                  <td className="num px-2.5 py-1 text-right text-ink">{fmt(depth[i], 1)}</td>
                  {curves.map((c) => (
                    <td key={c.mnem} className="num px-2.5 py-1 text-right text-ink">
                      {fmtVal(c.values[i])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
