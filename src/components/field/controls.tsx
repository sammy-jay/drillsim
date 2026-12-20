"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/Panel";
import type { FieldState } from "@/lib/field/model";

export type Act = (fn: (s: FieldState) => void) => void;

/* ------------------------------------------------------------------ */
/* Small controls                                                      */
/* ------------------------------------------------------------------ */

export function HudButton({
  children,
  onClick,
  active,
  disabled,
  title,
  hint,
  tone = "default",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  /** Accessible name and tooltip, for icon buttons. */
  title?: string;
  /** Tooltip only: the visible text stays the accessible name. */
  hint?: string;
  tone?: "default" | "accent" | "alarm" | "good";
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title ?? hint}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35",
        tone === "accent" && "bg-[#ff7a33] text-[#160a03] hover:bg-[#ff8c4d]",
        tone === "alarm" && "animate-pulse bg-[#d03b3b] text-white hover:bg-[#e04848]",
        tone === "good" && "bg-[#1f9d4d] text-white hover:bg-[#25b058]",
        tone === "default" && (active ? "bg-white/18 text-white ring-1 ring-white/25" : "bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white"),
        className,
      )}
    >
      {children}
    </button>
  );
}

export function HudSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  hint,
  disabled,
  marks,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
  hint?: ReactNode;
  disabled?: boolean;
  /** Shaded recommended band on the track. */
  marks?: [number, number];
}) {
  return (
    <label className={cn("block", disabled && "opacity-40")}>
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="font-medium text-white/65">{label}</span>
        <span className="font-mono font-semibold text-white tabular-nums">
          {step < 1 ? value.toFixed(1) : Math.round(value)} <span className="text-white/45">{unit}</span>
        </span>
      </div>
      <div className="relative mt-1">
        {marks && (
          <div
            className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[#5fe08a]/25"
            style={{ left: `${((marks[0] - min) / (max - min)) * 100}%`, width: `${((marks[1] - marks[0]) / (max - min)) * 100}%` }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="relative h-1.5 w-full cursor-pointer accent-[#ff7a33]"
        />
      </div>
      {hint && <div className="mt-0.5 text-[10.5px] text-white/45">{hint}</div>}
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className="flex gap-0.5 rounded-lg bg-white/[0.05] p-0.5">
      {items.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn("flex-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition", value === id ? "bg-white/15 text-white" : "text-white/50 hover:text-white/80")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
