import { Factory, Globe, HardHat, Layers, PencilRuler, ShieldCheck, Drill, Fuel, type LucideProps } from "lucide-react";
import type { Level, PathDef } from "@/lib/learn/types";
import { cn } from "@/components/ui/Panel";

const ICONS = { globe: Globe, layers: Layers, crane: PencilRuler, drill: Drill, shield: ShieldCheck, factory: Factory, pipeline: Fuel, hardhat: HardHat } as const;

export function PathIcon({ icon, ...props }: { icon: PathDef["icon"] } & LucideProps) {
  const I = ICONS[icon];
  return <I {...props} />;
}

export function ProgressRing({ pct, size = 44, stroke = 4, label }: { pct: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--panel-3)" }} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          style={{ stroke: v >= 1 ? "var(--good)" : "var(--accent)", transition: "stroke-dashoffset 400ms ease" }}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c.toFixed(2)}
          strokeDashoffset={(c * (1 - v)).toFixed(2)}
        />
      </svg>
      <span className="num absolute inset-0 grid place-items-center text-[10.5px] font-semibold text-ink">{label ?? `${Math.round(v * 100)}%`}</span>
    </div>
  );
}

export function Bar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-panel-3", className)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, pct * 100)}%`, background: pct >= 1 ? "var(--good)" : "var(--accent)" }} />
    </div>
  );
}

const LEVEL_STYLE: Record<Level, string> = {
  Foundation: "bg-[color-mix(in_oklab,var(--series-3)_14%,transparent)] text-[var(--series-3)] ring-[color-mix(in_oklab,var(--series-3)_35%,transparent)]",
  Intermediate: "bg-[color-mix(in_oklab,var(--series-1)_14%,transparent)] text-[var(--series-1)] ring-[color-mix(in_oklab,var(--series-1)_35%,transparent)]",
  Advanced: "bg-[color-mix(in_oklab,var(--series-7)_16%,transparent)] text-[var(--series-7)] ring-[color-mix(in_oklab,var(--series-7)_40%,transparent)]",
};

export function LevelChip({ level }: { level: Level }) {
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", LEVEL_STYLE[level])}>{level}</span>;
}
