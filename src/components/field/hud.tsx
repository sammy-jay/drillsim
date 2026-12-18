"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  ENVS,
  FORMATIONS,
  RESERVOIR,
  SECTIONS,
  TD,
  fgAt,
  formationAt,
  horizonDepth,
  ppAt,
  progressOf,
  weakPoint,
  type FieldState,
} from "@/lib/field/model";
import { cn } from "@/components/ui/Panel";

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

export function Glass({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "pointer-events-auto rounded-xl border border-white/10 bg-[#0c0e12]/78 text-[#eceae4] shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-md",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function HudTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5">
      <div className="text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">{children}</div>
      {right}
    </div>
  );
}

export function Readout({
  label,
  value,
  unit,
  tone = "default",
  bar,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: "default" | "good" | "warn" | "alarm";
  bar?: number;
}) {
  const color = tone === "alarm" ? "text-[#ff6b6b]" : tone === "warn" ? "text-[#ffc14d]" : tone === "good" ? "text-[#5fe08a]" : "text-white";
  const barColor = tone === "alarm" ? "bg-[#ff6b6b]" : tone === "warn" ? "bg-[#ffc14d]" : tone === "good" ? "bg-[#5fe08a]" : "bg-[#ff7a33]";
  return (
    <div className="min-w-0 rounded-lg bg-white/[0.04] px-2.5 py-1.5">
      <div className="truncate text-[10px] font-medium tracking-wide text-white/50 uppercase">{label}</div>
      <div className={cn("font-mono text-[15px] leading-tight font-semibold tabular-nums", color)}>
        {value}
        {unit && <span className="ml-1 text-[10px] font-normal text-white/45">{unit}</span>}
      </div>
      {bar !== undefined && (
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
          <div className={cn("h-full rounded-full transition-[width] duration-200", barColor)} style={{ width: `${Math.max(0, Math.min(1, bar)) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

/** Canvas that redraws when `version` changes, sized to its box at device pixel ratio. */
function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, version: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawRef.current(ctx, w, h);
  }, [version]);
  return ref;
}

const FONT = "10px ui-monospace, SFMono-Regular, Menlo, monospace";

function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/* ------------------------------------------------------------------ */
/* Seismic section                                                     */
/* ------------------------------------------------------------------ */

const IMPEDANCE: Record<string, number> = { recent: 3.6, "upper-shale": 5.1, aquifer: 4.7, limestone: 8.4, seal: 5.6, reservoir: 4.4, "lower-shale": 6.0 };

let seismicCache: { w: number; h: number; clean: Float32Array; noisy: Float32Array } | null = null;

function seismicField(w: number, h: number) {
  if (seismicCache && seismicCache.w === w && seismicCache.h === h) return seismicCache;
  const clean = new Float32Array(w * h);
  const noisy = new Float32Array(w * h);
  const maxFt = 10600;
  const half = 320;
  for (let x = 0; x < w; x++) {
    const r = Math.abs((x / (w - 1)) * 2 - 1) * half;
    const tops = FORMATIONS.map((f) => (f.top === 0 ? 0 : horizonDepth(f.top, r)));
    for (let k = 1; k < FORMATIONS.length; k++) {
      const z1 = IMPEDANCE[FORMATIONS[k - 1].id];
      let z2 = IMPEDANCE[FORMATIONS[k].id];
      // Gas cap lowers impedance near the crest: a bright spot.
      if (FORMATIONS[k].id === "reservoir" && tops[k] < RESERVOIR.goc) z2 = 3.4;
      const rc = (z2 - z1) / (z2 + z1);
      const y0 = (tops[k] / maxFt) * h;
      for (let y = Math.max(0, Math.floor(y0 - 10)); y < Math.min(h, y0 + 10); y++) {
        const s = (y - y0) / 2.6;
        const wv = (1 - 2 * s * s) * Math.exp(-s * s);
        clean[y * w + x] += rc * wv * 5;
      }
    }
    // Flat spot at the gas-oil and oil-water contacts inside the closure.
    const resTop = tops[5];
    for (const c of [RESERVOIR.goc, RESERVOIR.owc]) {
      if (resTop < c) {
        const y0 = (c / maxFt) * h;
        for (let y = Math.max(0, Math.floor(y0 - 6)); y < Math.min(h, y0 + 6); y++) {
          const s = (y - y0) / 2.2;
          clean[y * w + x] += 0.35 * (1 - 2 * s * s) * Math.exp(-s * s);
        }
      }
    }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // Unprocessed: noise, smear and a hyperbolic multiple.
      const r = Math.abs((x / (w - 1)) * 2 - 1);
      const hyper = Math.sqrt(y * y + (r * 90) ** 2);
      const mult = Math.sin(hyper * 0.55) * Math.exp(-Math.abs(hyper - h * 0.55) / 18) * 0.6;
      const yy = Math.min(h - 1, Math.max(0, Math.round(y + Math.sin(x * 0.09) * 4)));
      noisy[i] = clean[yy * w + x] * 0.6 + (hash(x, y) - 0.5) * 1.1 + mult;
    }
  seismicCache = { w, h, clean, noisy };
  return seismicCache;
}

export function SeismicPanel({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const acq = progressOf(s, "acquire");
    const proc = progressOf(s, "process");
    const interp = progressOf(s, "interpret");
    const spot = progressOf(s, "spot");
    const W = Math.round(w);
    const H = Math.round(h);
    const f = seismicField(W, H);
    const img = ctx.createImageData(W, H);
    const cols = Math.floor(acq * W);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const o = i * 4;
        if (x > cols) {
          img.data[o] = 12;
          img.data[o + 1] = 14;
          img.data[o + 2] = 18;
          img.data[o + 3] = 255;
          continue;
        }
        const v = Math.max(-1, Math.min(1, f.noisy[i] * (1 - proc) + f.clean[i] * proc));
        // Red-white-blue seismic colour map.
        const a = Math.abs(v);
        const base = 235 - a * 40;
        if (v >= 0) {
          img.data[o] = base;
          img.data[o + 1] = base * (1 - a * 0.85);
          img.data[o + 2] = base * (1 - a * 0.95);
        } else {
          img.data[o] = base * (1 - a * 0.95);
          img.data[o + 1] = base * (1 - a * 0.7);
          img.data[o + 2] = base;
        }
        img.data[o + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    // Acquisition sweep line.
    if (acq > 0 && acq < 1) {
      ctx.fillStyle = "rgba(125,249,255,0.9)";
      ctx.fillRect(cols, 0, 2, H);
    }
    // Interpretation: horizon picks and the closure.
    if (interp > 0) {
      const picks: [string, string][] = [
        ["aquifer", "#d6bd70"],
        ["limestone", "#8fb1c4"],
        ["seal", "#b48cff"],
        ["reservoir", "#3fe08a"],
      ];
      ctx.lineWidth = 1.6;
      for (const [id, color] of picks) {
        const fm = FORMATIONS.find((x) => x.id === id)!;
        ctx.strokeStyle = color;
        ctx.beginPath();
        const n = Math.floor(W * interp);
        for (let x = 0; x <= n; x++) {
          const r = Math.abs((x / (W - 1)) * 2 - 1) * 320;
          const y = (horizonDepth(fm.top, r) / 10600) * H;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (interp >= 1) {
        const y = (RESERVOIR.owc / 10600) * H;
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "#7dffb0";
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(125,255,176,0.95)";
        ctx.font = FONT;
        ctx.fillText("closure (spill point)", 6, y - 4);
        ctx.fillStyle = "rgba(255,120,80,0.95)";
        ctx.fillText("bright spot", W / 2 + 10, (RESERVOIR.top / 10600) * H - 6);
      }
    }
    if (spot > 0) {
      ctx.strokeStyle = `rgba(124,244,255,${spot})`;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, (TD / 10600) * H);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (acq === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("No data recorded yet", W / 2, H / 2);
      ctx.textAlign = "left";
    }
  }, version);
  return <canvas ref={ref} className="block h-[170px] w-full rounded-md" />;
}

/* ------------------------------------------------------------------ */
/* Mud-weight window                                                   */
/* ------------------------------------------------------------------ */

export function MudWindow({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const d = s.drill;
    const L = 30;
    const R = 6;
    const T = 6;
    const Bm = 16;
    const x0 = 8.4;
    const x1 = 17;
    const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (w - L - R);
    const Y = (ft: number) => T + (ft / TD) * (h - T - Bm);
    ctx.font = FONT;
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let v = 9; v <= 17; v += 2) {
      ctx.beginPath();
      ctx.moveTo(X(v), T);
      ctx.lineTo(X(v), h - Bm);
      ctx.stroke();
      ctx.fillText(String(v), X(v) - 5, h - 4);
    }
    for (let ft = 0; ft <= 9000; ft += 3000) {
      ctx.fillText(`${ft / 1000}k`, 2, Y(ft) + 3);
    }
    // Window fill.
    ctx.fillStyle = "rgba(95,224,138,0.08)";
    ctx.beginPath();
    for (let ft = 0; ft <= TD; ft += 100) ctx.lineTo(X(ppAt(ft)), Y(ft));
    for (let ft = TD; ft >= 0; ft -= 100) ctx.lineTo(X(fgAt(ft)), Y(ft));
    ctx.fill();
    const line = (fn: (ft: number) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let ft = 0; ft <= TD; ft += 50) ctx.lineTo(X(fn(ft)), Y(ft));
      ctx.stroke();
    };
    line(ppAt, "#4aa3ff");
    line(fgAt, "#ff6b6b");
    // Casing shoes.
    for (let i = 0; i < d.casingSet; i++) {
      const y = Y(SECTIONS[i].to);
      ctx.fillStyle = "#cfd3d6";
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(L + 7, y);
      ctx.lineTo(L, y - 6);
      ctx.fill();
    }
    // Mud weight and ECD to the bit.
    const yd = Y(d.depth);
    ctx.strokeStyle = "#ff9a3d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(d.mw), T);
    ctx.lineTo(X(d.mw), yd);
    ctx.stroke();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(X(d.ecd), T);
    ctx.lineTo(X(d.ecd), yd);
    ctx.stroke();
    ctx.setLineDash([]);
    // Weak point.
    const wp = weakPoint(d);
    ctx.fillStyle = "rgba(255,107,107,0.9)";
    ctx.fillRect(X(wp) - 1, Math.max(T, Y(d.casingSet > 0 ? SECTIONS[d.casingSet - 1].to : 0)) - 3, 3, 6);
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.moveTo(L, yd);
    ctx.lineTo(w - R, yd);
    ctx.stroke();
    // Legend.
    const leg: [string, string][] = [
      ["PP", "#4aa3ff"],
      ["FG", "#ff6b6b"],
      ["MW", "#ff9a3d"],
      ["ECD", "#ffd27a"],
    ];
    leg.forEach(([t, c], i) => {
      ctx.fillStyle = c;
      ctx.fillRect(w - 128 + i * 31, T + 2, 8, 3);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillText(t, w - 118 + i * 31, T + 7);
    });
  }, version);
  return <canvas ref={ref} className="block h-[190px] w-full" />;
}

/* ------------------------------------------------------------------ */
/* Wireline logs                                                       */
/* ------------------------------------------------------------------ */

function logValues(ft: number) {
  const f = formationAt(ft);
  let gr = f.gr + (hash(ft * 0.07, 1) - 0.5) * 14 + Math.sin(ft * 0.05) * 6;
  let res = f.res * (0.8 + hash(ft * 0.05, 2) * 0.4);
  if (f.id === "reservoir") {
    gr = 24 + (hash(ft * 0.11, 3) - 0.5) * 10;
    res = ft < RESERVOIR.goc ? 90 : ft < RESERVOIR.owc ? 38 : 0.7;
  }
  return { gr, res, lith: f };
}

export function LogPanel({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const top = 7000;
    const base = TD;
    const T = 16;
    const Y = (ft: number) => T + ((ft - top) / (base - top)) * (h - T - 4);
    const p = progressOf(s, "logs");
    const shoe = SECTIONS[1].to;
    // Logged interval: tool runs in to TD, then logs up.
    let loggedTop = base + 1;
    if (s.done.logs) loggedTop = shoe;
    else if (p > 0.3) loggedTop = TD - ((TD - shoe) * (p - 0.3)) / 0.7;
    const tw = (w - 34) / 3;
    const tx = [34, 34 + tw, 34 + tw * 2];
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ["LITH", "GR 0–150", "RES 0.2–200"].forEach((t, i) => ctx.fillText(t, tx[i] + 3, 10));
    for (let ft = 7000; ft <= base; ft += 500) {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillText(`${(ft / 1000).toFixed(1)}k`, 2, Y(ft) + 3);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(34, Y(ft));
      ctx.lineTo(w, Y(ft));
      ctx.stroke();
    }
    for (const x of tx) {
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.strokeRect(x, T, tw, h - T - 4);
    }
    if (loggedTop <= base) {
      for (let ft = Math.max(top, loggedTop); ft < base; ft += 20) {
        ctx.fillStyle = formationAt(ft).color;
        ctx.fillRect(tx[0] + 1, Y(ft), tw - 2, Y(ft + 20) - Y(ft) + 0.5);
      }
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "#5fe08a";
      ctx.beginPath();
      for (let ft = Math.max(top, loggedTop); ft <= base; ft += 10) ctx.lineTo(tx[1] + (logValues(ft).gr / 150) * tw, Y(ft));
      ctx.stroke();
      ctx.strokeStyle = "#ff6b6b";
      ctx.beginPath();
      for (let ft = Math.max(top, loggedTop); ft <= base; ft += 10) {
        const v = (Math.log10(Math.max(0.2, logValues(ft).res)) - Math.log10(0.2)) / (Math.log10(200) - Math.log10(0.2));
        ctx.lineTo(tx[2] + v * tw, Y(ft));
      }
      ctx.stroke();
    }
    if (s.done.petro) {
      const marks: [number, string, string][] = [
        [RESERVOIR.goc, "GOC", "#ff9a6b"],
        [RESERVOIR.owc, "OWC", "#4aa3ff"],
      ];
      for (const [ft, t, c] of marks) {
        ctx.strokeStyle = c;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(34, Y(ft));
        ctx.lineTo(w, Y(ft));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = c;
        ctx.fillText(t, w - 26, Y(ft) - 3);
      }
      ctx.fillStyle = "rgba(57,224,125,0.14)";
      ctx.fillRect(34, Y(RESERVOIR.goc), w - 34, Y(RESERVOIR.owc) - Y(RESERVOIR.goc));
    }
    if (loggedTop > base) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Run the logging tools to record", w / 2 + 16, h / 2);
      ctx.textAlign = "left";
    }
  }, version);
  return <canvas ref={ref} className="block h-[220px] w-full" />;
}

/* ------------------------------------------------------------------ */
/* Production chart                                                    */
/* ------------------------------------------------------------------ */

export function ProdChart({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const p = s.prod;
    const env = ENVS[s.env];
    const L = 34;
    const R = 30;
    const T = 8;
    const Bm = 16;
    const hist = p.history;
    const maxD = Math.max(365, hist.length ? hist[hist.length - 1].d : 0);
    const maxQ = Math.max(env.oilCap * 1.1, ...hist.map((x) => x.o + x.w));
    const pr0 = hist.length ? hist[0].p : p.pr;
    const X = (d: number) => L + (d / maxD) * (w - L - R);
    const Y = (q: number) => h - Bm - (q / maxQ) * (h - T - Bm);
    const YP = (pr: number) => h - Bm - (pr / (pr0 * 1.05)) * (h - T - Bm);
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let i = 0; i <= 4; i++) {
      const q = (maxQ * i) / 4;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(L, Y(q));
      ctx.lineTo(w - R, Y(q));
      ctx.stroke();
      ctx.fillText(q >= 1000 ? `${Math.round(q / 1000)}k` : String(Math.round(q)), 2, Y(q) + 3);
    }
    const years = Math.max(1, Math.floor(maxD / 365));
    const stepY = years > 12 ? 4 : years > 6 ? 2 : 1;
    for (let y = stepY; y <= years; y += stepY) ctx.fillText(`${y}y`, X(y * 365) - 6, h - 3);
    if (hist.length > 1) {
      // Water stacked on oil.
      ctx.fillStyle = "rgba(74,163,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(X(hist[0].d), Y(0));
      for (const x of hist) ctx.lineTo(X(x.d), Y(x.o + x.w));
      ctx.lineTo(X(hist[hist.length - 1].d), Y(0));
      ctx.fill();
      ctx.fillStyle = "rgba(57,224,125,0.45)";
      ctx.beginPath();
      ctx.moveTo(X(hist[0].d), Y(0));
      for (const x of hist) ctx.lineTo(X(x.d), Y(x.o));
      ctx.lineTo(X(hist[hist.length - 1].d), Y(0));
      ctx.fill();
      ctx.strokeStyle = "#39e07d";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const x of hist) ctx.lineTo(X(x.d), Y(x.o));
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      for (const x of hist) ctx.lineTo(X(x.d), YP(x.p));
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Production history appears after first oil", w / 2, h / 2);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.font = FONT;
    ctx.fillText("Pr", w - R + 6, YP(pr0) + 10);
    const leg: [string, string][] = [
      ["oil", "#39e07d"],
      ["water", "#4aa3ff"],
      ["pressure", "#ffffff"],
    ];
    leg.forEach(([t, c], i) => {
      ctx.fillStyle = c;
      ctx.fillRect(L + 6 + i * 52, T + 2, 8, 3);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillText(t, L + 17 + i * 52, T + 7);
    });
  }, version);
  return <canvas ref={ref} className="block h-[150px] w-full" />;
}
