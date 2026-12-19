"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { ChevronDown, ChevronUp, GripHorizontal } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import type { PanelPos } from "@/lib/field/save";

const DESKTOP = "(min-width: 768px)";

function subscribeMedia(cb: () => void) {
  const m = window.matchMedia(DESKTOP);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

/** True on tablet and desktop widths, where panels float and can be dragged. */
export function useIsDesktop() {
  return useSyncExternalStore(
    subscribeMedia,
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

const MARGIN = 6;

/** How far a panel may move [left, right, up, down] and stay inside the scene with its header visible. */
function limitsOf(node: HTMLElement | null, root: HTMLElement | null): [number, number, number, number] | null {
  if (!node || !root) return null;
  const r = node.getBoundingClientRect();
  const b = root.getBoundingClientRect();
  const head = 40;
  return [b.left + MARGIN - r.left, b.right - MARGIN - r.right, b.top + MARGIN - r.top, b.bottom - MARGIN - head - r.top];
}

/**
 * A HUD card that can be dragged by its header, minimised to its header and brought to the
 * front. The offset is relative to where the layout puts it, so the default arrangement
 * still adapts to the screen; double-click the header to snap it back.
 */
export function DragPanel({
  id,
  title,
  right,
  pos,
  onPos,
  bounds,
  front,
  onFront,
  children,
  className,
  bodyClassName,
  draggable = true,
}: {
  id: string;
  title: ReactNode;
  right?: ReactNode;
  pos: PanelPos | undefined;
  onPos: (id: string, pos: PanelPos) => void;
  bounds: RefObject<HTMLElement | null>;
  front: boolean;
  onFront: (id: string) => void;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  draggable?: boolean;
}) {
  const desktop = useIsDesktop();
  const canDrag = desktop && draggable;
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number; lim: [number, number, number, number]; moved: boolean } | null>(null);
  const x = canDrag ? (pos?.x ?? 0) : 0;
  const y = canDrag ? (pos?.y ?? 0) : 0;
  const min = Boolean(pos?.min);

  const limits = () => limitsOf(el.current, bounds.current);

  // Keep the panel on screen when the window shrinks.
  useEffect(() => {
    if (!canDrag) return;
    const fix = () => {
      const lim = limitsOf(el.current, bounds.current);
      if (!lim || (x === 0 && y === 0)) return;
      if (lim[0] > 0 || lim[1] < 0 || lim[2] > 0 || lim[3] < 0) onPos(id, { x: 0, y: 0, min });
    };
    window.addEventListener("resize", fix);
    return () => window.removeEventListener("resize", fix);
  }, [canDrag, bounds, id, x, y, min, onPos]);

  const onDown = (e: React.PointerEvent) => {
    onFront(id);
    if (!canDrag || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    const lim = limits();
    if (!lim) return;
    drag.current = { px: e.clientX, py: e.clientY, x, y, lim, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !el.current) return;
    const dx = Math.min(d.lim[1], Math.max(d.lim[0], e.clientX - d.px));
    const dy = Math.min(d.lim[3], Math.max(d.lim[2], e.clientY - d.py));
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    el.current.style.transform = `translate(${d.x + dx}px, ${d.y + dy}px)`;
    el.current.dataset.nx = String(d.x + dx);
    el.current.dataset.ny = String(d.y + dy);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !el.current || !d.moved) return;
    onPos(id, { x: Number(el.current.dataset.nx ?? d.x), y: Number(el.current.dataset.ny ?? d.y), min });
  };

  return (
    <div
      ref={el}
      onPointerDownCapture={() => onFront(id)}
      style={canDrag ? { transform: `translate(${x}px, ${y}px)` } : undefined}
      className={cn(
        "pointer-events-auto flex min-h-0 flex-col rounded-xl border border-white/10 bg-[#0c0e12]/80 text-[#eceae4] shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-md",
        front ? "z-20" : "z-10",
        className,
        min ? "max-h-fit" : "max-h-full",
      )}
    >
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => {
          if (canDrag && !(e.target as HTMLElement).closest("button")) onPos(id, { x: 0, y: 0, min });
        }}
        title={canDrag ? "Drag to move · double-click to reset" : undefined}
        className={cn("group flex shrink-0 touch-none items-center gap-2 px-3 pt-2 pb-1.5 select-none", canDrag && "cursor-grab active:cursor-grabbing")}
      >
        {canDrag && <GripHorizontal className="size-3.5 shrink-0 text-white/25 transition group-hover:text-white/60" />}
        <div className="min-w-0 flex-1 truncate text-[10.5px] font-semibold tracking-[0.12em] text-white/55 uppercase">{title}</div>
        {right}
        <button
          type="button"
          onClick={() => onPos(id, { x: pos?.x ?? 0, y: pos?.y ?? 0, min: !min })}
          title={min ? "Expand" : "Minimise"}
          aria-label={min ? "Expand panel" : "Minimise panel"}
          className="-mr-1 rounded-md p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
        >
          {min ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
        </button>
      </div>
      {!min && <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", bodyClassName)}>{children}</div>}
    </div>
  );
}

/** Section inside a panel body. */
export function Section({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("border-t border-white/8 first:border-t-0", className)}>
      {title && (
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5">
          <div className="text-[10px] font-semibold tracking-[0.12em] text-white/45 uppercase">{title}</div>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}
