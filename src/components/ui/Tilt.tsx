"use client";

import { useRef, type ElementType, type PointerEvent, type ReactNode } from "react";
import { cn } from "./Panel";

/**
 * Leans its content toward the pointer in 3D and moves a soft highlight with it. Styling comes
 * from the `.tilt` rules in globals.css (flat for touch screens and reduced motion). Writes CSS
 * variables directly, so moving the pointer never re-renders React.
 */
export function Tilt({
  children,
  className,
  max = 7,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  /** Largest lean, degrees. */
  max?: number;
  as?: ElementType;
}) {
  const ref = useRef<HTMLElement>(null);
  const frame = useRef(0);

  function move(e: PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.dataset.active = "";
      el.style.setProperty("--ry", `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    });
  }

  function leave() {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    delete el.dataset.active;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  return (
    <Tag ref={ref} className={cn("tilt", className)} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </Tag>
  );
}
