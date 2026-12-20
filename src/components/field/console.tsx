"use client";

import { memo, useId, useState, type PointerEvent } from "react";
import {
  FORMATIONS,
  PLANS,
  PLAN_LIST,
  RESERVOIR,
  formationAt,
  horizonDepth,
  mdOf,
  padWells,
  posAt,
  wellName,
  type FieldState,
  type PlanId,
} from "@/lib/field/model";
import { gaugesOf } from "@/lib/field/ops";
import { FT_U } from "@/lib/field/wells";
import { FONT, useCanvas } from "./hud";
import { REC_SPAN, type Channel, type Recorder } from "./recorder";
import { cn } from "@/components/ui/Panel";

const num = (v: number) => Math.round(v).toLocaleString("en-US");

/* ------------------------------------------------------------------ */
/* Analog gauges                                                       */
/* ------------------------------------------------------------------ */

const SWEEP = 270;
const angleOf = (k: number) => -SWEEP / 2 + SWEEP * Math.min(1.02, Math.max(-0.02, k));
const polar = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [Math.round((50 + r * Math.cos(a)) * 100) / 100, Math.round((50 + r * Math.sin(a)) * 100) / 100];
};
function arc(r: number, k0: number, k1: number) {
  const [x0, y0] = polar(r, angleOf(k0));
  const [x1, y1] = polar(r, angleOf(k1));
  return `M${x0} ${y0} A${r} ${r} 0 ${(k1 - k0) * SWEEP > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

type Zone = { from: number; to: number; color: string };

type Second = { unit: string; max: number; step: number };
const NONE: Zone[] = [];

/** Everything on the gauge that never moves. */
const DialFace = memo(function DialFace({ label, unit, max, step, minor, zones, second }: { label: string; unit: string; max: number; step: number; minor: number; zones: Zone[]; second?: Second }) {
  const id = useId();
  const n = Math.round(max / step);
  const ticks = Array.from({ length: n * minor + 1 }, (_, i) => i / (n * minor));
  return (
    <>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9ccd1" />
          <stop offset="0.35" stopColor="#5d6168" />
          <stop offset="0.65" stopColor="#8d9299" />
          <stop offset="1" stopColor="#2c2f34" />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.5" cy="0.42" r="0.62">
          <stop offset="0" stopColor="#23262c" />
          <stop offset="1" stopColor="#0b0c0f" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49.5" fill={`url(#${id}b)`} />
      <circle cx="50" cy="50" r="45.5" fill="#050607" />
      <circle cx="50" cy="50" r="44.5" fill={`url(#${id}f)`} />
      {zones.map((z) => (
        <path key={`${z.from}${z.color}`} d={arc(42, z.from / max, z.to / max)} fill="none" stroke={z.color} strokeWidth="2.6" opacity="0.85" />
      ))}
      {ticks.map((k, i) => {
        const big = i % minor === 0;
        const [x0, y0] = polar(43.2, angleOf(k));
        const [x1, y1] = polar(big ? 37 : 40.4, angleOf(k));
        return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#eceae4" strokeWidth={big ? 1.1 : 0.5} opacity={big ? 0.95 : 0.55} />;
      })}
      {Array.from({ length: n + 1 }, (_, i) => {
        const [x, y] = polar(second ? 32.4 : 31, angleOf(i / n));
        const v = i * step;
        return (
          <text key={i} x={x} y={y + 2.2} textAnchor="middle" fontSize={second ? 5.4 : 7.6} fontWeight={600} fill="#eceae4">
            {v >= 1000 ? `${v / 1000}k` : v}
          </text>
        );
      })}
      {second && (
        <>
          <path d={arc(25, 0, 1)} fill="none" stroke="#ff9a5c" strokeWidth="0.5" opacity="0.8" />
          {Array.from({ length: Math.round(second.max / second.step) + 1 }, (_, i) => {
            const k = (i * second.step) / second.max;
            const [x0, y0] = polar(25, angleOf(k));
            const [x1, y1] = polar(22.6, angleOf(k));
            const [tx, ty] = polar(19, angleOf(k));
            return (
              <g key={i}>
                <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#ff9a5c" strokeWidth="0.8" />
                <text x={tx} y={ty + 1.6} textAnchor="middle" fontSize="4.4" fill="#ffb98e">
                  {i * second.step}
                </text>
              </g>
            );
          })}
          <text x="50" y="40.5" textAnchor="middle" fontSize="3.9" fontWeight={600} fill="#ffb98e">
            WOB {second.unit}
          </text>
        </>
      )}
      {!second && (
        <text x="50" y="37.5" textAnchor="middle" fontSize="7" fill="#c3c6cc" fontWeight={600}>
          {label}
        </text>
      )}
      <rect x={second ? 37 : 35.5} y={second ? 70 : 69} width={second ? 26 : 29} height={second ? 10 : 13} rx="1.8" fill="#040506" stroke="#3a3d43" strokeWidth="0.5" />
      <text x="50" y={second ? 85 : 89.5} textAnchor="middle" fontSize={second ? 4.4 : 6.2} fill="#a9adb5">
        {unit}
      </text>
    </>
  );
});

/** A round panel gauge with a steel bezel: the kind bolted to the driller's console. */
export function Dial({
  label,
  unit,
  value,
  max,
  step,
  minor = 5,
  zones = NONE,
  digits = 0,
  second,
  wob = 0,
  className,
  hint,
}: {
  label: string;
  unit: string;
  value: number;
  max: number;
  /** Value between numbered ticks. */
  step: number;
  minor?: number;
  zones?: Zone[];
  digits?: number;
  /** Inner scale for a second pointer: weight on bit on the weight indicator. */
  second?: Second;
  wob?: number;
  className?: string;
  hint?: string;
}) {
  const needle = (k: number) => ({ transform: `rotate(${angleOf(k).toFixed(1)}deg)`, transformOrigin: "50px 50px", transition: "transform 130ms linear" });
  return (
    <svg viewBox="0 0 100 100" className={cn("block", className)} role="img" aria-label={`${label}: ${value.toFixed(digits)} ${unit}${second ? `, weight on bit ${Math.round(wob)} ${second.unit}` : ""}`}>
      <title>{hint ?? label}</title>
      <DialFace label={label} unit={unit} max={max} step={step} minor={minor} zones={zones} second={second} />
      <text x="50" y={second ? 77.6 : 78.7} textAnchor="middle" fontSize={second ? 7.6 : 9.6} fontWeight={700} fill="#ffcf9e" fontFamily="ui-monospace, monospace">
        {value.toFixed(digits)}
      </text>
      {second && (
        <g style={needle(wob / second.max)}>
          <path d="M49.2 50 L49.7 26 L50.3 26 L50.8 50 Z" fill="#ff7a33" />
        </g>
      )}
      <g style={needle(value / max)}>
        <path d="M48.6 57 L49.5 12 L50 9.5 L50.5 12 L51.4 57 Z" fill="#f4f2ec" />
      </g>
      <circle cx="50" cy="50" r="4.2" fill="#2b2e34" stroke="#767b83" strokeWidth="0.8" />
      <path d="M14 38 A40 40 0 0 1 86 38 A60 46 0 0 0 14 38 Z" fill="#ffffff" opacity="0.07" />
    </svg>
  );
}

const GREEN = "#2fa35a";
const AMBER = "#c98500";
const RED = "#d03b3b";
const WOB_SCALE: Second = { unit: "klbf", max: 60, step: 10 };
const HOOK_ZONES: Zone[] = [{ from: 500, to: 600, color: RED }];
const SPP_ZONES: Zone[] = [{ from: 4300, to: 5000, color: RED }];
const TORQUE_ZONES: Zone[] = [
  { from: 26, to: 32, color: AMBER },
  { from: 32, to: 40, color: RED },
];
const RETURN_ZONES: Zone[] = [
  { from: 0, to: 85, color: AMBER },
  { from: 92, to: 108, color: GREEN },
  { from: 115, to: 200, color: RED },
];

/** The driller's gauge cluster: weight indicator, pump pressure, torque, rotary and return flow. */
export function GaugeCluster({ s }: { s: FieldState }) {
  const g = gaugesOf(s);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[linear-gradient(160deg,#3a3e45,#1d2024_55%,#2a2d33)] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),inset_0_-2px_8px_rgba(0,0,0,0.6)]">
      <Dial
        className="w-[49%]"
        label="Weight indicator"
        unit="hookload, klb"
        value={g.hookload}
        max={600}
        step={100}
        zones={HOOK_ZONES}
        second={WOB_SCALE}
        wob={g.wob}
        hint="White needle: weight hanging on the hook. Orange needle: weight on bit. If the hookload drops suddenly, part of the string is gone."
      />
      <div className="grid w-[51%] grid-cols-2 gap-1.5">
        <Dial label="Pump" unit="psi" value={g.spp} max={5000} step={1000} zones={SPP_ZONES} hint="Stand-pipe pressure. Falling at constant pump strokes: washout or lost string. Rising: the annulus is packing off." />
        <Dial label="Torque" unit="kft·lb" value={g.torque} max={40} step={10} digits={1} zones={TORQUE_ZONES} hint="Rotary torque at surface. Above the red line the tool joints can twist off." />
        <Dial label="Rotary" unit="rpm" value={g.rpm} max={200} step={50} hint="Top-drive speed." />
        <Dial
          label="Returns"
          unit="% of flow"
          value={g.returns}
          max={200}
          step={50}
          zones={RETURN_ZONES}
          hint="Return-flow paddle. 100% means everything pumped comes back. More: the well is flowing. Less: mud is being lost."
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rig recorder (strip chart)                                          */
/* ------------------------------------------------------------------ */

const LANES: { id: Channel; label: string; unit: string; span: number; digits: number }[] = [
  { id: "hookload", label: "Hookload", unit: "klb", span: 60, digits: 0 },
  { id: "torque", label: "Torque", unit: "kft·lb", span: 8, digits: 1 },
  { id: "spp", label: "Pump press.", unit: "psi", span: 400, digits: 0 },
  { id: "returns", label: "Returns", unit: "%", span: 30, digits: 0 },
  { id: "pit", label: "Pit volume", unit: "bbl", span: 20, digits: 0 },
  { id: "gas", label: "Total gas", unit: "u", span: 20, digits: 0 },
];

export function RecorderChart({ rec, version }: { rec: Recorder; version: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useCanvas((ctx, w, h) => {
    const L = 68;
    const R = 46;
    const B = 13;
    const lh = (h - B) / LANES.length;
    const all = rec.samples;
    const now = all.length ? all[all.length - 1].t : 0;
    const X = (t: number) => L + ((t - now + REC_SPAN) / REC_SPAN) * (w - L - R);
    ctx.font = FONT;
    for (let k = 0; k <= 4; k++) {
      const x = L + ((w - L - R) * k) / 4;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h - B);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.textAlign = "center";
      ctx.fillText(k === 4 ? "now" : `−${Math.round(REC_SPAN * (1 - k / 4))} s`, x, h - 2);
    }
    const at = hover === null ? null : all.reduce<(typeof all)[number] | null>((b, x) => (!b || Math.abs(X(x.t) - hover) < Math.abs(X(b.t) - hover) ? x : b), null);
    LANES.forEach((lane, i) => {
      const y0 = i * lh + 3;
      const y1 = (i + 1) * lh - 3;
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.beginPath();
      ctx.moveTo(0, (i + 1) * lh);
      ctx.lineTo(w, (i + 1) * lh);
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(lane.label, 0, (y0 + y1) / 2 - 1);
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillText(lane.unit, 0, (y0 + y1) / 2 + 10);
      if (!all.length) return;
      let lo = Infinity;
      let hi = -Infinity;
      for (const x of all) {
        lo = Math.min(lo, x[lane.id]);
        hi = Math.max(hi, x[lane.id]);
      }
      const mid = (lo + hi) / 2;
      const half = Math.max(lane.span / 2, ((hi - lo) / 2) * 1.08);
      const Y = (v: number) => y1 - ((v - (mid - half)) / (2 * half)) * (y1 - y0);
      ctx.strokeStyle = "#ff9a5c";
      ctx.lineWidth = 1.5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      all.forEach((x, j) => (j ? ctx.lineTo(X(x.t), Y(x[lane.id])) : ctx.moveTo(X(x.t), Y(x[lane.id]))));
      ctx.stroke();
      const v = at ?? all[all.length - 1];
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "right";
      ctx.fillText(v[lane.id] >= 1000 ? num(v[lane.id]) : v[lane.id].toFixed(lane.digits), w, (y0 + y1) / 2 + 4);
      if (at) {
        ctx.beginPath();
        ctx.arc(X(at.t), Y(at[lane.id]), 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    for (const m of rec.marks) {
      ctx.strokeStyle = "rgba(255,107,107,0.8)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X(m), 0);
      ctx.lineTo(X(m), h - B);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (at) {
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(at.t), 0);
      ctx.lineTo(X(at.t), h - B);
      ctx.stroke();
    }
    if (!all.length) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.textAlign = "center";
      ctx.fillText("Recording starts when the rig is drilling", w / 2, h / 2);
    }
    ctx.textAlign = "left";
  }, `${version}|${hover}`);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="Rig recorder: hookload, torque, pump pressure, returns, pit volume and gas over the last 100 seconds"
      className="block h-[228px] w-full cursor-crosshair"
      onPointerMove={(e) => setHover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
      onPointerLeave={() => setHover(null)}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Vertical section: where the wells go, at true scale                 */
/* ------------------------------------------------------------------ */

const BASE_FT = 10_200;

export function WellPath({ s, version, plans, highlight, near }: { s: FieldState; version: number; plans?: boolean; highlight?: PlanId | null; near?: boolean }) {
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const d = s.drill;
  const plan = PLANS[d.plan];
  const td = plan.shoes[2];
  const here = posAt(d, d.depth);
  const drilling = s.stage !== "survey" && s.stage !== "plan" && s.stage !== "rigup";

  // True scale in both directions: the same ft per pixel sideways and down.
  const frame = (w: number, h: number) => {
    const L = 30;
    const T = 4;
    const span = near ? 1500 : BASE_FT;
    const fp = span / (h - T - 4);
    const cx = near ? here.x : 0;
    const top = near ? Math.max(0, here.tvd - span * 0.55) : 0;
    const X = (u: number) => L + (w - L) / 2 + (u - cx) / FT_U / fp;
    const Y = (ft: number) => T + (ft - top) / fp;
    return { L, T, fp, cx, top, span, X, Y, U: (px: number) => cx + (px - L - (w - L) / 2) * fp * FT_U };
  };

  function nearest(w: number, h: number, at: { x: number; y: number }) {
    const { X, Y } = frame(w, h);
    let best = { md: 0, p: posAt(d, 0) };
    let dist = Infinity;
    for (let md = 0; md <= td; md += 25) {
      const p = posAt(d, md);
      const q = (X(p.x) - at.x) ** 2 + (Y(p.tvd) - at.y) ** 2;
      if (q < dist) {
        dist = q;
        best = { md, p };
      }
    }
    return best;
  }

  const ref = useCanvas((ctx, w, h) => {
    const { L, top, span, X, Y, U } = frame(w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(L, 0, w - L, h);
    ctx.clip();
    // Rock layers.
    for (let k = 0; k < FORMATIONS.length; k++) {
      const f = FORMATIONS[k];
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(L, h);
      for (let px = L; px <= w; px += 4) ctx.lineTo(px, f.top === 0 ? Y(0) : Y(horizonDepth(f.top, U(px))));
      ctx.lineTo(w, h);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(12,14,18,0.62)";
    ctx.fillRect(L, 0, w - L, h);
    ctx.font = FONT;
    const contact = (ft: number, text: string) => {
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      let on = false;
      for (let px = L; px <= w; px += 3) {
        const inside = horizonDepth(RESERVOIR.top, U(px)) < ft;
        if (inside && !on) ctx.moveTo(px, Y(ft));
        else if (inside) ctx.lineTo(px, Y(ft));
        on = inside;
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (near) {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.textAlign = "right";
        ctx.fillText(text, w - 5, Y(ft) - 3);
        ctx.textAlign = "left";
      }
    };
    if (s.done.interpret) {
      contact(RESERVOIR.goc, "gas-oil contact");
      contact(RESERVOIR.owc, "oil-water contact");
    }
    const trace = (p: PlanId, sides: readonly number[], a: number, b: number) => {
      ctx.beginPath();
      const step = near ? 20 : 60;
      for (let md = a; ; md += step) {
        const q = posAt({ plan: p, sidetracks: sides as number[] }, Math.min(md, b));
        if (md === a) ctx.moveTo(X(q.x), Y(q.tvd));
        else ctx.lineTo(X(q.x), Y(q.tvd));
        if (md >= b) break;
      }
      ctx.stroke();
    };
    const tag = (text: string, x: number, y: number, color: string) => {
      const tw = ctx.measureText(text).width + 13;
      const bx = Math.min(w - tw - 2, Math.max(L + 2, x - tw / 2));
      const by = Math.min(h - 16, Math.max(2, y));
      ctx.fillStyle = "rgba(8,10,13,0.82)";
      ctx.fillRect(bx, by, tw, 13);
      ctx.fillStyle = color;
      ctx.fillRect(bx, by, 3, 13);
      ctx.fillStyle = "#f2f0ea";
      ctx.fillText(text, bx + 7, by + 10);
    };
    // Other plans and finished wells.
    const tags: [string, number, number, string][] = [];
    const built = new Set(s.wells.map((x) => x.plan));
    if (plans)
      for (const p of PLAN_LIST) {
        if (p.id === d.plan || built.has(p.id)) continue;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = highlight === p.id ? 3 : 1.5;
        ctx.globalAlpha = highlight && highlight !== p.id ? 0.4 : 1;
        ctx.setLineDash([5, 4]);
        trace(p.id, [], 0, p.shoes[2]);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        const e = posAt({ plan: p.id, sidetracks: [] }, p.shoes[2]);
        tags.push([`Slot ${p.slot}`, X(e.x), Y(e.tvd) + 5, p.color]);
      }
    for (const r of s.wells) {
      const p = PLANS[r.plan];
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      trace(r.plan, r.sidetracks, 0, r.depth);
      const e = posAt(r, r.depth);
      tags.push([r.name, X(e.x), Y(e.tvd) + 5, p.color]);
    }
    // Abandoned holes of the current well.
    for (const q of d.lost) {
      ctx.strokeStyle = "rgba(190,195,200,0.7)";
      ctx.lineWidth = 1.5;
      trace(d.plan, d.sidetracks.slice(0, q.n), q.ko, q.to);
    }
    // Current well: plan ahead, hole behind.
    ctx.strokeStyle = plan.color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    trace(d.plan, d.sidetracks, drilling ? d.depth : 0, td);
    ctx.setLineDash([]);
    if (drilling && d.depth > 0) {
      ctx.strokeStyle = "rgba(6,8,11,0.85)";
      ctx.lineWidth = 5;
      trace(d.plan, d.sidetracks, 0, d.depth);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      trace(d.plan, d.sidetracks, 0, d.depth);
      if (d.fish) {
        ctx.strokeStyle = "#ff6b6b";
        ctx.lineWidth = 4;
        trace(d.plan, d.sidetracks, Math.min(d.fish.top, d.fish.base - (near ? 12 : 90)), d.fish.base);
      }
      for (let i = 0; i < d.casingSet; i++) {
        const q = posAt(d, plan.shoes[i]);
        ctx.fillStyle = "#ffffff";
        for (const sg of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(X(q.x) + sg * 2, Y(q.tvd) - 7);
          ctx.lineTo(X(q.x) + sg * 2, Y(q.tvd));
          ctx.lineTo(X(q.x) + sg * 7, Y(q.tvd));
          ctx.fill();
        }
      }
      ctx.fillStyle = "#ff7a33";
      ctx.strokeStyle = "#0c0e12";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(X(here.x), Y(here.tvd), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const e = posAt(d, td);
    tags.push([drilling ? wellName(s.wells.length) : `Slot ${plan.slot}`, X(e.x), Y(e.tvd) + 5, plan.color]);
    if (!near) {
      // Keep neighbouring labels apart.
      tags.sort((a, b) => a[1] - b[1]);
      tags.forEach((t, i) => {
        for (let j = 0; j < i; j++) if (Math.abs(tags[j][1] - t[1]) < 46 && Math.abs(tags[j][2] - t[2]) < 14) t[2] = tags[j][2] + 15;
      });
      for (const t of tags) tag(...t);
    }
    if (hover) {
      const q = nearest(w, h, hover);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(X(q.p.x), Y(q.p.tvd), 3, 0, Math.PI * 2);
      ctx.fill();
      tag(`${num(mdOf(s, q.md))} ft MD · ${num(q.p.tvd)} TVD · ${Math.round(q.p.inc)}°`, X(q.p.x), Y(q.p.tvd) - 20, formationAt(q.p.geo).color);
    }
    ctx.restore();
    // Depth scale.
    const step = near ? 250 : 2000;
    for (let ft = Math.ceil(top / step) * step; ft < top + span; ft += step) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillText(near ? (ft / 1000).toFixed(2) : `${ft / 1000}k`, 0, Math.max(9, Y(ft) + 3));
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(L, Y(ft));
      ctx.lineTo(w, Y(ft));
      ctx.stroke();
    }
  }, `${version}|${near}|${plans}|${highlight}|${hover?.x}|${hover?.y}`);

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover({ x: e.clientX - r.left, y: e.clientY - r.top });
  };
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Vertical section of the pad at true scale. ${plan.name}: ${num(here.tvd)} ft TVD, inclination ${Math.round(here.inc)} degrees`}
      className="block h-[250px] w-full cursor-crosshair rounded-md"
      onPointerMove={move}
      onPointerLeave={() => setHover(null)}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Cellar                                                              */
/* ------------------------------------------------------------------ */

/** Plan view of the cellar (or subsea template): which slots are drilled and where the rig sits. */
export function CellarMap({ s, selected, onPick, onHover }: { s: FieldState; selected?: PlanId | null; onPick?: (id: PlanId) => void; onHover?: (id: PlanId | null) => void }) {
  const done = padWells(s);
  const slots = [...PLAN_LIST].sort((a, b) => a.slot - b.slot);
  const name = s.env === "onshore" ? "Cellar" : s.env === "shallow" ? "Wellhead platform" : "Subsea template";
  return (
    <div className="rounded-lg border border-white/10 bg-[repeating-linear-gradient(45deg,#1b1d21_0_6px,#17191c_6px_12px)] p-2">
      <div className="mb-1.5 flex justify-between text-[10px] text-white/55">
        <span>{name} · 4 slots, 8 m apart</span>
        <span>{done.length} drilled</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {slots.map((p) => {
          const r = done.find((w) => w.plan === p.id);
          const here = s.drill.plan === p.id && s.stage !== "produce";
          const active = here && !r && s.stage !== "survey" && s.stage !== "plan";
          const open = !r && !active && !(s.drill.plan === p.id && s.done.tree);
          const pickable = open && onPick;
          const sel = selected === p.id;
          const body = (
            <>
              <svg viewBox="0 0 40 40" className="mx-auto block size-9" aria-hidden>
                <circle cx="20" cy="20" r="17" fill="#0b0c0e" stroke={sel || active ? p.color : "#5b5f66"} strokeWidth={sel ? 3 : 1.6} strokeDasharray={open && !sel ? "3 3" : undefined} />
                {!open && <circle cx="20" cy="20" r="11" fill="none" stroke="#9aa0a8" strokeWidth="2.5" />}
                {!open && <circle cx="20" cy="20" r="5" fill={p.color} />}
                {active && Array.from({ length: 4 }, (_, i) => <rect key={i} x={i % 2 ? 33 : 1} y={i < 2 ? 1 : 33} width="6" height="6" fill="#ff7a33" />)}
              </svg>
              <div className="mt-0.5 truncate text-[10px] font-semibold text-white/85">{r ? r.name : active ? wellName(s.wells.length) : `Slot ${p.slot}`}</div>
              <div className="truncate text-[9px] text-white/45">{r ? (p.role === "injector" ? "injector" : "producer") : active ? "rig here" : "open"}</div>
            </>
          );
          return pickable ? (
            <button
              key={p.id}
              type="button"
              aria-pressed={sel}
              title={`${p.name}: ${p.profile}`}
              onClick={() => onPick(p.id)}
              onPointerEnter={() => onHover?.(p.id)}
              onPointerLeave={() => onHover?.(null)}
              className={cn("rounded-md py-1 text-center transition hover:bg-white/10", sel && "bg-white/10")}
            >
              {body}
            </button>
          ) : (
            <div key={p.id} className="rounded-md py-1 text-center" title={`${p.name}: ${p.profile}`}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
