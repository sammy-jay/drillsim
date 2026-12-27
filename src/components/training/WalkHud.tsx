"use client";

import { MousePointer2 } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import type { WalkSpot } from "@/components/field/engine/walk";

export type Pose = { x: number; y: number; z: number; yaw: number; moving: boolean };

/** Centre-screen crosshair with what it rests on. */
export function Crosshair({ label, sub, tone = "default" }: { label?: string | null; sub?: string; tone?: "default" | "hazard" | "found" }) {
  const ring = tone === "hazard" ? "border-[#ffb547]" : tone === "found" ? "border-[#3ddc84]" : label ? "border-white" : "border-white/55";
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <div className="relative flex flex-col items-center">
        <div className={cn("size-5 rounded-full border-2 transition-all", ring, label ? "scale-110" : "scale-75")} />
        <div className="absolute top-1/2 left-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
        {label && (
          <div className="absolute top-8 flex flex-col items-center whitespace-nowrap">
            <span className="rounded-md bg-black/65 px-2 py-0.5 text-[12.5px] font-semibold text-white shadow">{label}</span>
            {sub && <span className="mt-0.5 rounded bg-black/45 px-1.5 text-[11px] text-white/75">{sub}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Heading strip: 0° is the back of the location (−z), as on the site plan. */
export function Compass({ yaw }: { yaw: number }) {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const ticks: { at: number; label: string | null }[] = [];
  for (let a = -90; a <= 90; a += 15) {
    const h = Math.round(deg + a);
    const n = ((h % 360) + 360) % 360;
    ticks.push({ at: a, label: n % 45 === 0 ? DIRS[n / 45] : null });
  }
  const off = deg % 15;
  return (
    <div className="pointer-events-none relative h-7 w-[min(420px,70vw)] overflow-hidden rounded-full border border-white/10 bg-black/45 backdrop-blur">
      {ticks.map((t, i) => (
        <div key={i} className="absolute top-0 flex h-full -translate-x-1/2 flex-col items-center justify-center" style={{ left: `${50 + ((t.at - off) / 180) * 100}%` }}>
          {t.label ? <span className={cn("text-[11px] font-bold", t.label === "N" ? "text-[#ff9a5c]" : "text-white/85")}>{t.label}</span> : <span className="h-2 w-px bg-white/35" />}
        </div>
      ))}
      <div className="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-[#ff7a33]" />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10.5px] text-white/55">{Math.round(deg).toString().padStart(3, "0")}°</div>
    </div>
  );
}

/* Site plan of the onshore location, scene metres, north (the back of the pad, −z) up. */
const MX0 = -64;
const MX1 = 64;
const MZ0 = -98;
const MZ1 = 10;

export function MiniMap({
  pose,
  rigX,
  spots,
  marks = [],
  onSpot,
}: {
  pose: Pose | null;
  rigX: number;
  spots: WalkSpot[];
  marks?: { x: number; z: number }[];
  onSpot?: (id: string) => void;
}) {
  const W = 200;
  const H = (W * (MZ1 - MZ0)) / (MX1 - MX0);
  const sx = (x: number) => ((x - MX0) / (MX1 - MX0)) * W;
  const sz = (z: number) => ((z - MZ0) / (MZ1 - MZ0)) * H;
  const rect = (x0: number, z0: number, x1: number, z1: number, fill: string, key: string) => (
    <rect key={key} x={sx(Math.min(x0, x1))} y={sz(Math.min(z0, z1))} width={Math.abs(sx(x1) - sx(x0))} height={Math.abs(sz(z1) - sz(z0))} fill={fill} rx={1} />
  );
  return (
    <div className="pointer-events-auto rounded-xl border border-white/10 bg-black/55 p-1.5 backdrop-blur">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Site plan of the location">
        {rect(-63, 6, 63, -95.5, "#3a352c", "pad")}
        <rect x={sx(-62)} y={sz(-94)} width={sx(62) - sx(-62)} height={sz(4) - sz(-94)} fill="none" stroke="#8c9094" strokeWidth={0.6} strokeDasharray="2 2" />
        {rect(rigX - 7.5, 6.5, rigX + 7.5, -6.5, "#5b6a7d", "rig")}
        <circle cx={sx(rigX)} cy={sz(0)} r={1.6} fill="#ff7a33" />
        {rect(rigX - 1.1, -15, rigX + 1.1, -36, "#4b5058", "catwalk")}
        {rect(rigX - 10, -18, rigX - 2, -27, "#5d5448", "rackL")}
        {rect(rigX + 2, -18, rigX + 10, -27, "#5d5448", "rackR")}
        {rect(34.7, -3.4, 47.3, -15.8, "#3f6f8d", "pits")}
        {rect(36, -16.5, 44, -25, "#27548a", "pumps")}
        {rect(25.5, -9.5, 30.5, -13.5, "#7a3a2e", "choke")}
        {rect(-29, -6, -23, -10, "#8a2b22", "koomey")}
        {rect(-40, -6, -31, -21, "#6b6f73", "power")}
        {rect(-42, -23, -30, -33, "#9a9a92", "fuel")}
        {rect(35, -29, 47, -35, "#31586e", "water")}
        {rect(40, -39.5, 48, -42.5, "#2f7a52", "logging")}
        {rect(-41, -68, -2, -82, "#c9c9c2", "camp")}
        {marks.map((m, i) => (
          <circle key={i} cx={sx(m.x)} cy={sz(m.z)} r={2.4} fill="#3ddc84" stroke="#0b1a10" strokeWidth={0.8} />
        ))}
        {spots.map((s) => (
          <g key={s.id} className={onSpot ? "cursor-pointer" : undefined} onClick={() => onSpot?.(s.id)}>
            <title>{`Go to: ${s.label}`}</title>
            <circle cx={sx(s.x)} cy={sz(s.z)} r={5} fill="transparent" />
            <circle cx={sx(s.x)} cy={sz(s.z)} r={1.7} fill="#ffffff" opacity={0.75} />
          </g>
        ))}
        {pose && (
          <g transform={`translate(${sx(pose.x)} ${sz(pose.z)}) rotate(${(-pose.yaw * 180) / Math.PI})`}>
            <path d="M0 -6 L4 4 L0 2 L-4 4 Z" fill="#ff7a33" stroke="#1a0b02" strokeWidth={0.8} />
          </g>
        )}
      </svg>
    </div>
  );
}

/** Click-to-look prompt while the mouse is free. */
export function LookPrompt({ text }: { text: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <div className="flex items-center gap-2 rounded-xl bg-black/60 px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-lg backdrop-blur">
        <MousePointer2 className="size-4 text-[#ff9a5c]" /> {text}
      </div>
    </div>
  );
}
