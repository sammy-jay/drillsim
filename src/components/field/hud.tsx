"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  ENVS,
  FORMATIONS,
  RESERVOIR,
  PLAN_LIST,
  facilityOf,
  fgAt,
  formationAt,
  geoAt,
  horizonDepth,
  liftOf,
  padOf,
  posAt,
  ppAt,
  progressOf,
  sectionEnd,
  shoeDepth,
  vogel,
  weakPoint,
  wellTD,
  type FieldState,
  type KillSheet,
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
  small,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: "default" | "good" | "warn" | "alarm";
  bar?: number;
  small?: boolean;
  /** Explanation shown on hover. */
  hint?: string;
}) {
  const color = tone === "alarm" ? "text-[#ff6b6b]" : tone === "warn" ? "text-[#ffc14d]" : tone === "good" ? "text-[#5fe08a]" : "text-white";
  const barColor = tone === "alarm" ? "bg-[#ff6b6b]" : tone === "warn" ? "bg-[#ffc14d]" : tone === "good" ? "bg-[#5fe08a]" : "bg-[#ff7a33]";
  return (
    <div title={hint} className={cn("min-w-0 rounded-lg bg-white/[0.04]", small ? "px-2 py-1" : "px-2.5 py-1.5", hint && "cursor-help")}>
      <div className={cn("truncate font-medium tracking-wide text-white/50 uppercase", small ? "text-[9px]" : "text-[10px]")}>{label}</div>
      <div className={cn("truncate font-mono leading-tight font-semibold tabular-nums", small ? "text-[12.5px]" : "text-[15px]", color)}>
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
export function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, version: number | string) {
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

export const FONT = "10px ui-monospace, SFMono-Regular, Menlo, monospace";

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

let offCanvas: HTMLCanvasElement | null = null;
function offscreen(w: number, h: number) {
  offCanvas ??= document.createElement("canvas");
  if (offCanvas.width !== w || offCanvas.height !== h) {
    offCanvas.width = w;
    offCanvas.height = h;
  }
  return offCanvas;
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
    // putImageData ignores the device-pixel scale, so paint offscreen and draw it scaled.
    const off = offscreen(W, H);
    off.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, w, h);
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
      // Planned wells. The survey grid is 320 scene units each side of the crest.
      const bold = s.drill.plan;
      for (const plan of PLAN_LIST) {
        const main = plan.id === bold;
        ctx.globalAlpha = main ? spot : spot * 0.85;
        ctx.strokeStyle = "rgba(10,12,16,0.75)";
        ctx.lineWidth = main ? 4 : 3;
        for (let pass = 0; pass < 2; pass++) {
          ctx.beginPath();
          for (let md = 0; md <= plan.shoes[2]; md += 100) {
            const q = posAt({ plan: plan.id, sidetracks: [] }, md);
            ctx.lineTo(W / 2 + (q.x / 640) * W, (q.tvd / 10600) * H);
          }
          ctx.stroke();
          ctx.strokeStyle = plan.color;
          ctx.lineWidth = main ? 2.2 : 1.6;
        }
      }
      ctx.globalAlpha = 1;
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
    const td = wellTD(d);
    const Y = (ft: number) => T + (ft / td) * (h - T - Bm);
    const pp = (md: number) => ppAt(geoAt(d, md)) + (d.lens > 0 && md > d.depth - 120 && md <= d.depth ? d.lens : 0);
    const fg = (md: number) => fgAt(geoAt(d, md));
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
    for (let ft = 0; ft < td - 600; ft += 3000) {
      ctx.fillText(`${ft / 1000}k`, 2, Y(ft) + 3);
    }
    // Window fill.
    ctx.fillStyle = "rgba(95,224,138,0.08)";
    ctx.beginPath();
    for (let ft = 0; ft <= td; ft += 100) ctx.lineTo(X(pp(ft)), Y(ft));
    for (let ft = td; ft >= 0; ft -= 100) ctx.lineTo(X(fg(ft)), Y(ft));
    ctx.fill();
    const line = (fn: (ft: number) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let ft = 0; ft <= td; ft += 50) ctx.lineTo(X(fn(ft)), Y(ft));
      ctx.stroke();
    };
    line(pp, "#3987e5");
    line(fg, "#e66767");
    // Casing shoes.
    for (let i = 0; i < d.casingSet; i++) {
      const y = Y(sectionEnd(d, i));
      ctx.fillStyle = "#cfd3d6";
      ctx.beginPath();
      ctx.moveTo(L, y);
      ctx.lineTo(L + 7, y);
      ctx.lineTo(L, y - 6);
      ctx.fill();
    }
    // Mud weight and ECD to the bit.
    const yd = Y(d.depth);
    ctx.strokeStyle = "#f2f0ea";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(d.mw), T);
    ctx.lineTo(X(d.mw), yd);
    ctx.stroke();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#f2f0ea";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(X(d.ecd), T);
    ctx.lineTo(X(d.ecd), yd);
    ctx.stroke();
    ctx.setLineDash([]);
    // Weak point.
    const wp = weakPoint(d);
    ctx.fillStyle = "rgba(255,107,107,0.9)";
    ctx.fillRect(X(wp) - 1, Math.max(T, Y(shoeDepth(d))) - 3, 3, 6);
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.moveTo(L, yd);
    ctx.lineTo(w - R, yd);
    ctx.stroke();
    // Legend.
    const leg: [string, string, boolean][] = [
      ["Pore", "#3987e5", false],
      ["Frac", "#e66767", false],
      ["Mud", "#f2f0ea", false],
      ["ECD", "#f2f0ea", true],
    ];
    leg.forEach(([t, c, dash], i) => {
      const x = w - 168 + i * 42;
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.setLineDash(dash ? [2, 2] : []);
      ctx.beginPath();
      ctx.moveTo(x, T + 4);
      ctx.lineTo(x + 10, T + 4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillText(t, x + 13, T + 7);
    });
  }, version);
  return <canvas ref={ref} className="block h-[190px] w-full" />;
}

/* ------------------------------------------------------------------ */
/* Wireline logs                                                       */
/* ------------------------------------------------------------------ */

function logValues(ft: number, at: { geo: number; tvd: number }) {
  const f = formationAt(at.geo);
  let gr = f.gr + (hash(ft * 0.07, 1) - 0.5) * 14 + Math.sin(ft * 0.05) * 6;
  let res = f.res * (0.8 + hash(ft * 0.05, 2) * 0.4);
  if (f.id === "reservoir") {
    gr = 24 + (hash(ft * 0.11, 3) - 0.5) * 10;
    res = at.tvd < RESERVOIR.goc ? 90 : at.tvd < RESERVOIR.owc ? 38 : 0.7;
  }
  return { gr, res, lith: f };
}

export function LogPanel({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const d = s.drill;
    const base = wellTD(d);
    const shoe = sectionEnd(d, 1);
    const top = Math.floor((shoe - 100) / 250) * 250;
    const at = (md: number) => posAt(d, md);
    const T = 16;
    const Y = (ft: number) => T + ((ft - top) / (base - top)) * (h - T - 4);
    const p = progressOf(s, "logs");
    // Logged interval: tool runs in to TD, then logs up.
    let loggedTop = base + 1;
    if (s.done.logs) loggedTop = shoe;
    else if (p > 0.3) loggedTop = base - ((base - shoe) * (p - 0.3)) / 0.7;
    const tw = (w - 34) / 3;
    const tx = [34, 34 + tw, 34 + tw * 2];
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ["LITH", "GR 0–150", "RES 0.2–200"].forEach((t, i) => ctx.fillText(t, tx[i] + 3, 10));
    const grid = base - top > 3500 ? 1000 : 500;
    for (let ft = Math.ceil(top / grid) * grid; ft <= base; ft += grid) {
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
        ctx.fillStyle = formationAt(at(ft).geo).color;
        ctx.fillRect(tx[0] + 1, Y(ft), tw - 2, Y(ft + 20) - Y(ft) + 0.5);
      }
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "#5fe08a";
      ctx.beginPath();
      for (let ft = Math.max(top, loggedTop); ft <= base; ft += 10) ctx.lineTo(tx[1] + (logValues(ft, at(ft)).gr / 150) * tw, Y(ft));
      ctx.stroke();
      ctx.strokeStyle = "#ff6b6b";
      ctx.beginPath();
      for (let ft = Math.max(top, loggedTop); ft <= base; ft += 10) {
        const v = (Math.log10(Math.max(0.2, logValues(ft, at(ft)).res)) - Math.log10(0.2)) / (Math.log10(200) - Math.log10(0.2));
        ctx.lineTo(tx[2] + v * tw, Y(ft));
      }
      ctx.stroke();
    }
    if (s.done.petro) {
      // Net pay: reservoir rock above the water.
      ctx.fillStyle = "rgba(57,224,125,0.16)";
      for (let ft = top; ft < base; ft += 20) {
        const q = at(ft);
        if (formationAt(q.geo).id === "reservoir" && q.tvd > RESERVOIR.goc && q.tvd < RESERVOIR.owc) ctx.fillRect(34, Y(ft), w - 34, Y(ft + 20) - Y(ft));
      }
      // Contacts where the hole crosses them inside the reservoir.
      for (const [c, label, color] of [
        [RESERVOIR.goc, "GOC", "#ff9a6b"],
        [RESERVOIR.owc, "OWC", "#4aa3ff"],
      ] as const) {
        let md = 0;
        for (let ft = top; ft < base; ft += 10) if (at(ft).tvd < c && at(ft + 10).tvd >= c && formationAt(at(ft).geo).id === "reservoir") md = ft;
        if (!md) continue;
        ctx.strokeStyle = color;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(34, Y(md));
        ctx.lineTo(w, Y(md));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillText(label, w - 22, Y(md) - 3);
      }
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
    const fac = facilityOf(s);
    const L = 34;
    const R = 30;
    const T = 8;
    const Bm = 16;
    const hist = p.history;
    const maxD = Math.max(365, hist.length ? hist[hist.length - 1].d : 0);
    const maxQ = Math.max(fac.oilCap * 1.1, ...hist.map((x) => x.o + x.w));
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

/* ------------------------------------------------------------------ */
/* Mud log: ROP, corrected d-exponent and total gas vs depth           */
/* ------------------------------------------------------------------ */

export function MudLog({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const d = s.drill;
    const tr = d.trace;
    const T = 16;
    const span = 2400;
    const bottom = Math.max(span, d.depth + 60);
    const rock = (md: number) => formationAt(geoAt(d, md));
    const top = bottom - span;
    const Y = (ft: number) => T + ((ft - top) / span) * (h - T - 4);
    const L = 30;
    const strip = 7;
    const tw = (w - L - strip - 2) / 3;
    const tx = [L + strip + 2, L + strip + 2 + tw, L + strip + 2 + tw * 2];
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ["ROP 0–250", "Dxc 0.4–2.0", "GAS 1–1000u"].forEach((t, i) => ctx.fillText(t, tx[i] + 3, 10));
    for (let ft = Math.ceil(top / 500) * 500; ft <= bottom; ft += 500) {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillText(`${(ft / 1000).toFixed(1)}k`, 1, Y(ft) + 3);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(L, Y(ft));
      ctx.lineTo(w, Y(ft));
      ctx.stroke();
    }
    for (const x of tx) {
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.strokeRect(x, T, tw, h - T - 4);
    }
    // Lithology strip.
    for (let ft = Math.max(0, top); ft < Math.min(bottom, d.depth); ft += 20) {
      ctx.fillStyle = rock(ft).color;
      ctx.fillRect(L, Y(ft), strip, Y(ft + 20) - Y(ft) + 0.5);
    }
    const vis = tr.filter((x) => x.d >= top - 40);
    const curve = (fx: (x: (typeof tr)[number]) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      vis.forEach((x, i) => (i ? ctx.lineTo(fx(x), Y(x.d)) : ctx.moveTo(fx(x), Y(x.d))));
      ctx.stroke();
    };
    const c01 = (v: number) => Math.max(0, Math.min(1, v));
    curve((x) => tx[0] + c01(x.rop / 250) * tw, "#ff9a3d");
    curve((x) => tx[1] + c01((x.dxc - 0.4) / 1.6) * tw, "#5fd4ff");
    curve((x) => tx[2] + c01(Math.log10(Math.max(1, x.gas)) / 3) * tw, "#ff6b6b");
    // Normal compaction trend for the d-exponent, fitted to the shallow shales.
    const sh = tr.filter((x) => x.d > sectionEnd(d, 0) && geoAt(d, x.d) < 7000 && rock(x.d).lith === "shale");
    if (sh.length > 8) {
      const n = sh.length;
      const mx = sh.reduce((a, x) => a + x.d, 0) / n;
      const my = sh.reduce((a, x) => a + x.dxc, 0) / n;
      const k = sh.reduce((a, x) => a + (x.d - mx) * (x.dxc - my), 0) / Math.max(1, sh.reduce((a, x) => a + (x.d - mx) ** 2, 0));
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "rgba(95,212,255,0.55)";
      ctx.beginPath();
      ctx.moveTo(tx[1] + c01((my + k * (top - mx) - 0.4) / 1.6) * tw, Y(top));
      ctx.lineTo(tx[1] + c01((my + k * (bottom - mx) - 0.4) / 1.6) * tw, Y(bottom));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Bit.
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.moveTo(L, Y(d.depth));
    ctx.lineTo(w, Y(d.depth));
    ctx.stroke();
    if (!tr.length) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("The mud log records as you drill", w / 2 + 16, h / 2);
      ctx.textAlign = "left";
    }
  }, version);
  return <canvas ref={ref} className="block h-[200px] w-full" />;
}

/* ------------------------------------------------------------------ */
/* Kill sheet                                                          */
/* ------------------------------------------------------------------ */

export function KillSheetView({ k, progress, version }: { k: KillSheet; progress: number | null; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const L = 38;
    const B = 14;
    const T = 6;
    const total = k.strokes * 2.2;
    const maxP = Math.max(k.icp, k.fcp) * 1.15;
    const X = (stk: number) => L + (stk / total) * (w - L - 6);
    const Y = (p: number) => h - B - (p / maxP) * (h - B - T);
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let i = 0; i <= 3; i++) {
      const p = (maxP * i) / 3;
      ctx.fillText(String(Math.round(p / 10) * 10), 2, Y(p) + 3);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(L, Y(p));
      ctx.lineTo(w, Y(p));
      ctx.stroke();
    }
    ctx.fillText("0", X(0) - 2, h - 2);
    ctx.fillText(`${k.strokes} stk (bit)`, X(k.strokes) - 24, h - 2);
    ctx.strokeStyle = "#ff9a3d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(0), Y(k.icp));
    ctx.lineTo(X(k.strokes), Y(k.fcp));
    ctx.lineTo(X(total), Y(k.fcp));
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.fillText(`ICP ${Math.round(k.icp)}`, X(0) + 4, Y(k.icp) - 4);
    ctx.fillText(`FCP ${Math.round(k.fcp)}`, X(k.strokes) + 4, Y(k.fcp) - 4);
    if (progress !== null) {
      const stk = progress * total;
      const dpp = stk < k.strokes ? k.icp + ((k.fcp - k.icp) * stk) / k.strokes : k.fcp;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(X(stk), Y(dpp), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, version);
  const row = (label: string, value: string, unit?: string, tone?: string) => (
    <div className="flex items-baseline justify-between gap-2 border-t border-white/8 py-0.5 text-[11.5px]">
      <span className="text-white/60">{label}</span>
      <span className={cn("font-mono font-semibold tabular-nums", tone ?? "text-white")}>
        {value}
        {unit && <span className="ml-1 text-[10px] font-normal text-white/45">{unit}</span>}
      </span>
    </div>
  );
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-3">
        <div>
          {row("SIDPP", Math.round(k.sidpp).toString(), "psi")}
          {row("SICP", Math.round(k.sicp).toString(), "psi")}
          {row("Pit gain", k.pitGain.toFixed(1), "bbl")}
          {row("TVD", Math.round(k.tvd).toLocaleString("en-US"), "ft")}
          {row("MAASP", Math.round(k.maasp).toString(), "psi", k.sicp > k.maasp ? "text-[#ff6b6b]" : undefined)}
        </div>
        <div>
          {row("Kill mud", k.kmw.toFixed(1), "ppg", "text-[#ff9a3d]")}
          {row("SCR", Math.round(k.scr).toString(), "psi")}
          {row("ICP", Math.round(k.icp).toString(), "psi")}
          {row("FCP", Math.round(k.fcp).toString(), "psi")}
          {row("Influx", k.influxType, `${k.influxGrad.toFixed(2)} psi/ft`, k.influxType === "gas" ? "text-[#ffc14d]" : undefined)}
        </div>
      </div>
      <div className="mt-2 text-[10.5px] text-white/50">Drill-pipe pressure schedule (Wait &amp; Weight)</div>
      <canvas ref={ref} className="mt-1 block h-[90px] w-full" />
      <div className="mt-1 font-mono text-[10px] leading-snug text-white/45">
        KMW = {k.omw.toFixed(1)} + {Math.round(k.sidpp)} ÷ (0.052 × {Math.round(k.tvd)}) · FCP = SCR × KMW ÷ OMW
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nodal analysis: inflow (IPR) vs outflow (VLP)                       */
/* ------------------------------------------------------------------ */

export function NodalChart({ s, version }: { s: FieldState; version: number }) {
  const ref = useCanvas((ctx, w, h) => {
    const p = s.prod;
    const lift = liftOf(s);
    const pr = p.pr;
    const qmax = lift.qmax;
    const L = 34;
    const B = 14;
    const T = 8;
    const R = 8;
    const maxP = reservoirP0(s) * 1.05;
    const X = (q: number) => L + (q / qmax) * (w - L - R);
    const Y = (pw: number) => h - B - (pw / maxP) * (h - B - T);
    ctx.font = FONT;
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let i = 0; i <= 3; i++) {
      const pw = (maxP * i) / 3;
      ctx.fillText(`${(pw / 1000).toFixed(1)}k`, 2, Y(pw) + 3);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(L, Y(pw));
      ctx.lineTo(w - R, Y(pw));
      ctx.stroke();
    }
    ctx.fillText("liquid rate →", w - 72, h - 2);
    // IPR.
    ctx.strokeStyle = "#5fe08a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const pw = pr * (1 - i / 40);
      ctx.lineTo(X(vogel(qmax, pw, pr)), Y(pw));
    }
    ctx.stroke();
    // Lift floor.
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L, Y(lift.floor));
    ctx.lineTo(w - R, Y(lift.floor));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillText(p.esp ? "ESP intake" : "natural-flow limit", L + 4, Y(lift.floor) - 3);
    // VLP through the operating point.
    const liquid = p.oil + p.water;
    if (p.online && liquid > 1 && !p.dead) {
      ctx.strokeStyle = "#ff9a3d";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const q = (qmax * i) / 40;
        const pw = lift.floor + (p.pwf - lift.floor) * Math.pow(q / liquid, 1.6);
        if (pw > maxP) break;
        ctx.lineTo(X(q), Y(pw));
      }
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(X(liquid), Y(p.pwf), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const leg: [string, string][] = [
      ["IPR", "#5fe08a"],
      ["VLP+choke", "#ff9a3d"],
    ];
    leg.forEach(([t, c], i) => {
      ctx.fillStyle = c;
      ctx.fillRect(L + 6 + i * 44, h - 7, 8, 3);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillText(t, L + 17 + i * 44, h - 2);
    });
  }, version);
  return <canvas ref={ref} className="block h-[140px] w-full" />;
}

function reservoirP0(s: FieldState) {
  const h = s.prod.history;
  return h.length ? Math.max(h[0].p, s.prod.pr) : s.prod.pr;
}

/* ------------------------------------------------------------------ */
/* Process flow diagram                                                */
/* ------------------------------------------------------------------ */

function Pipe({ d, rate, color, max }: { d: string; rate: number; color: string; max: number }) {
  const on = rate > 0.001;
  const dur = on ? Math.max(0.35, 2.6 - (rate / max) * 2.2) : 0;
  return (
    <g>
      <path d={d} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={5} strokeLinecap="round" />
      {on && (
        <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeDasharray="6 8" strokeLinecap="round">
          <animate attributeName="stroke-dashoffset" from="28" to="0" dur={`${dur.toFixed(2)}s`} repeatCount="indefinite" />
        </path>
      )}
    </g>
  );
}

function Unit({ x, y, w, h, label, sub, active, rx = 5 }: { x: number; y: number; w: number; h: number; label: string; sub?: string; active?: boolean; rx?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={active ? "rgba(255,122,51,0.16)" : "rgba(255,255,255,0.05)"} stroke={active ? "#ff9a5c" : "rgba(255,255,255,0.25)"} />
      <text x={x + w / 2} y={y + h / 2 + (sub ? -2 : 4)} textAnchor="middle" fontSize="10.5" fill="rgba(255,255,255,0.9)" fontWeight={600}>
        {label}
      </text>
      {sub && (
        <text x={x + w / 2} y={y + h / 2 + 10} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.55)" fontFamily="ui-monospace, monospace">
          {sub}
        </text>
      )}
    </g>
  );
}

export function ProcessFlow({ s }: { s: FieldState }) {
  const p = s.prod;
  const env = ENVS[s.env];
  const fac = facilityOf(s);
  const pad = padOf(s);
  const on = p.online && !p.dead;
  const oil = on ? p.oil : 0;
  const water = on ? p.water : 0;
  const gas = on ? p.gas : 0;
  const liquidMax = fac.liquidCap;
  const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toString());
  const onshore = s.env === "onshore";
  return (
    <svg viewBox="0 0 300 150" className="block w-full" role="img" aria-label="Process flow diagram">
      <Pipe d="M44 75 H56" rate={oil + water} color="#c9a46a" max={liquidMax} />
      <Pipe d="M92 75 H104" rate={oil + water} color="#c9a46a" max={liquidMax} />
      <Pipe d="M164 75 H184" rate={oil} color="#39e07d" max={fac.oilCap} />
      <Pipe d="M134 54 V26 H184" rate={gas} color="#ffd27a" max={20} />
      <Pipe d="M134 96 V124 H184" rate={water} color="#4aa3ff" max={liquidMax} />
      <Pipe d="M240 75 H246" rate={oil} color="#39e07d" max={fac.oilCap} />
      <Unit x={2} y={58} w={42} h={34} label={pad.producers > 1 ? `${pad.producers} wells` : s.env === "deep" ? "Subsea" : "Well"} sub={`${Math.round(p.thp)} psi`} active={on} />
      <Unit x={56} y={60} w={36} h={30} label="Choke" sub={`${Math.round(p.choke)}%`} active={on} />
      <Unit x={104} y={54} w={60} h={42} rx={18} label="Separator" sub="3-phase" active={on} />
      <Unit x={184} y={58} w={56} h={34} label={onshore ? "Treater" : "Stabiliser"} sub={`${fmt(oil)} bopd`} active={oil > 0} />
      <Unit x={246} y={58} w={52} h={34} label="Storage" sub={`${Math.round((p.tank / env.storageBbl) * 100)}%`} active={p.offload > 0} />
      <Unit x={184} y={10} w={114} h={32} label={onshore ? "Fuel gas + flare" : "Fuel + reinjection"} sub={`${p.gas.toFixed(1)} MMscf/d`} active={gas > 0} />
      <Unit x={184} y={108} w={114} h={32} label={pad.injectors ? "Treat + inject" : "Water treatment"} sub={pad.injectors ? `${fmt(p.winj)} bwpd in` : `${fmt(water)} bwpd`} active={water > 0} />
      <text x={272} y={104} textAnchor="middle" fontSize="8.5" fill="rgba(255,255,255,0.5)">
        {p.offload > 0 ? `offloading ${Math.round(p.offload * 100)}%` : `${p.offloads} offloads`}
      </text>
    </svg>
  );
}
