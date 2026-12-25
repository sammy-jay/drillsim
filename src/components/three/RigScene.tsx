"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Env } from "@/lib/field/model";
import { cn } from "@/components/ui/Panel";

export type Telemetry = { depth: number; rpm: number; wob: number; flow: number; mw: number };

/**
 * A live 3D rig drilling ahead, used as a backdrop on the landing, dashboard and sign-in pages.
 * three.js and the scene load after the page has painted, only while the view is near the
 * screen, and the loop pauses whenever it is off screen or the tab is hidden. Until the first
 * frame is ready (or when WebGL is missing) the `poster` shows instead.
 */
export function RigScene({
  env,
  night = { dark: 0.62, light: 0.12 },
  path,
  onTelemetry,
  poster,
  className,
  quality = "auto",
}: {
  env: Env;
  /** Time of day per theme, 0 = noon .. 1 = night. */
  night?: { dark: number; light: number };
  /** Fly-through position read every frame (0 = rig .. 1 = bit). Leave out to play the loop. */
  path?: RefObject<number>;
  onTelemetry?: (t: Telemetry) => void;
  poster?: ReactNode;
  className?: string;
  quality?: "auto" | "high" | "low";
}) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const nightRef = useRef(night);
  const telemetryRef = useRef(onTelemetry);
  useEffect(() => {
    nightRef.current = night;
    telemetryRef.current = onTelemetry;
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let raf = 0;
    let near = false;
    let started = false;
    let scene: import("./showcase").Showcase | null = null;
    const pointer = { x: 0, y: 0 };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    const themeNight = () => {
      const n = nightRef.current;
      return document.documentElement.dataset.theme === "light" ? n.light : n.dark;
    };

    const onPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.x = clamp1(((e.clientX - r.left) / r.width) * 2 - 1);
      pointer.y = clamp1(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    // A machine that can't keep a looping scene moving gets a still frame instead, so the page
    // around it stays smooth: after the scene is ready, ~4 s of frames are timed, and below
    // 20 fps the loop stops drawing. Theme changes and resizes still redraw it.
    let still = false;
    let redrawOnce = false;
    let redrawUntil = 0;
    let probeT = 0;
    let probeN = 0;
    // Resizing clears the canvas: draw it again.
    const resizeObs = new ResizeObserver(() => {
      redrawOnce = true;
    });
    resizeObs.observe(el);

    const themeObs = new MutationObserver(() => {
      if (!scene) return;
      scene.night = themeNight();
      // The light fades to the new theme over a second or two.
      redrawUntil = performance.now() + 2500;
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    let last = performance.now();
    let frames = 0;
    let sinceTel = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // rAF timestamps can be slightly older than the last performance.now(): never step backwards.
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      if (!scene || !near || document.hidden) return;
      if (still) {
        if (!redrawOnce && now > redrawUntil) return;
        redrawOnce = false;
      }
      scene.update(dt, { path: path ? path.current : null, px: pointer.x, py: pointer.y, still: reduced || still });
      if (scene.ready && ++frames === 3) setReady(true);
      if (!path && frames > 3 && !still && dt < 0.5 && probeT < 4) {
        probeT += dt;
        probeN++;
        if (probeT >= 4 && probeN / probeT < 20) {
          // Settle on the opening shot of the rig: a moment of frames lets the x-ray fade out.
          still = true;
          scene.hold();
          redrawUntil = now + 1500;
        }
      }
      sinceTel += dt;
      const tel = telemetryRef.current;
      if (tel && sinceTel > 0.2) {
        sinceTel = 0;
        tel(scene.telemetry());
      }
    };

    const start = async () => {
      if (started) return;
      started = true;
      try {
        const { Showcase } = await import("./showcase");
        // Building the scene is heavy: let the page finish hydrating and answer input first.
        await new Promise<void>((r) => (window.requestIdleCallback ? window.requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 200)));
        if (disposed) return;
        scene = new Showcase(el, { env, night: themeNight(), quality: small ? "low" : quality });
        last = performance.now();
        raf = requestAnimationFrame(loop);
      } catch {
        // No WebGL (or it failed to start): keep the poster.
        scene = null;
      }
    };

    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (near) void start();
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      resizeObs.disconnect();
      themeObs.disconnect();
      window.removeEventListener("pointermove", onPointer);
      scene?.dispose();
    };
  }, [env, path, quality]);

  return (
    <div className={cn("overflow-hidden", className ?? "relative")} aria-hidden>
      <div className={cn("absolute inset-0 transition-opacity duration-1000", ready ? "opacity-0" : "opacity-100")}>{poster ?? <ScenePoster />}</div>
      <div ref={host} className={cn("pointer-events-none absolute inset-0 transition-opacity duration-1000 [&_canvas]:!h-full [&_canvas]:!w-full", ready ? "opacity-100" : "opacity-0")} />
    </div>
  );
}

function clamp1(v: number) {
  return Math.max(-1, Math.min(1, v));
}

/** Shown while the scene loads: a dusk sky over a dark horizon with a rig silhouette. */
export function ScenePoster() {
  return (
    <div className="absolute inset-0 bg-[linear-gradient(180deg,#1a2233_0%,#3b3346_38%,#8a5a4a_58%,#1b1712_60%,#0d0c0b_100%)] [[data-theme=light]_&]:bg-[linear-gradient(180deg,#8fb3d9_0%,#c5d8ea_45%,#efe3cf_58%,#9a8a6c_60%,#6b5d47_100%)]">
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full opacity-70">
        <g fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="1.4">
          <path d="M262 180 L276 64 L290 180 M266 150 L286 150 M269 122 L283 122 M272 94 L280 94 M266 150 L283 122 M286 150 L269 122 M269 122 L280 94 M283 122 L272 94" />
        </g>
        <rect x="248" y="176" width="58" height="6" fill="#000" fillOpacity="0.6" />
      </svg>
      <div className="absolute inset-0 animate-pulse bg-[radial-gradient(40%_30%_at_70%_58%,rgba(255,170,90,0.22),transparent_70%)]" />
    </div>
  );
}
