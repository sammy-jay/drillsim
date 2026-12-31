"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Env } from "@/lib/field/model";
import { cn } from "@/components/ui/Panel";
import { warmPainters } from "@/components/field/engine/paint-pool";

export type Telemetry = { depth: number; rpm: number; wob: number; flow: number; mw: number };

/**
 * Devices that couldn't keep the scene moving are remembered for a month: building the scene
 * freezes a slow machine for seconds, only to end on a still frame, so they get the poster.
 */
const SLOW_KEY = "drillsim.scene.slow";
const SLOW_DAYS = 30;

function skipLiveScene() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  if ((nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory ?? 8) <= 2) return true;
  try {
    const at = Number(localStorage.getItem(SLOW_KEY));
    return Boolean(at) && Date.now() - at < SLOW_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function rememberSlow() {
  try {
    localStorage.setItem(SLOW_KEY, String(Date.now()));
  } catch {
    // Private mode or storage full: it will just be measured again next time.
  }
}

/**
 * A live 3D rig drilling ahead, used as a backdrop on the landing, dashboard and sign-in pages.
 * three.js and the scene load after the page has painted, only while the view is near the
 * screen, and the loop pauses whenever it is off screen or the tab is hidden. Until the first
 * frame is ready (or when WebGL is missing) the `poster` shows instead. Changing `env` swaps the
 * location in place: the current rig keeps drawing until the new one is ready to draw.
 */
export function RigScene({
  env,
  night = { dark: 0.62, light: 0.12 },
  path,
  onTelemetry,
  poster,
  className,
  quality = "auto",
  prefetch,
  prefetchNow = false,
  onEnvShown,
}: {
  env: Env;
  /** Other locations to build in the background once this one runs smoothly, for instant switching. */
  prefetch?: Env[];
  /** Start building `prefetch` as soon as the scene is up, e.g. once the pointer reaches the location picker. */
  prefetchNow?: boolean;
  /** Called when a change of `env` has finished and the new location is on show. */
  onEnvShown?: (env: Env) => void;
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
  const envRef = useRef(env);
  const shownRef = useRef(onEnvShown);
  const prefetchRef = useRef(prefetch);
  const prefetchNowRef = useRef(prefetchNow);
  const sceneRef = useRef<import("./showcase").Showcase | null>(null);
  useEffect(() => {
    nightRef.current = night;
    telemetryRef.current = onTelemetry;
    shownRef.current = onEnvShown;
    prefetchRef.current = prefetch;
    prefetchNowRef.current = prefetchNow;
  });

  // A new location is switched in place, not by building a whole new scene.
  useEffect(() => {
    envRef.current = env;
    sceneRef.current?.setEnv(env);
  }, [env]);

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

    // After the scene is ready its frames are timed for 1.5 s at a time: below 28 fps it drops a
    // quality level (contact shadows first, then resolution) and is timed again. A machine still
    // under 20 fps at the lowest level gets a still frame instead, so the page around it stays
    // smooth (but never on frames slowed by building the other locations in the background). Theme changes and resizes still redraw it, and a scroll-driven scene redraws once
    // when the scrolling stops, at the matching shot.
    let still = false;
    let shownPath = -1;
    let settleAt = 0;
    let redrawOnce = false;
    let redrawUntil = 0;
    let probeT = 0;
    let probeN = 0;
    let probed = false;
    let probeBusy = false;
    let prefetched = false;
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
      // Until the first frames are up the scene keeps updating, even on a machine already known to be slow.
      if (still && frames > 3) {
        const p = path ? path.current : null;
        if (p !== null && Math.abs(p - shownPath) > 0.003) {
          shownPath = p;
          settleAt = now + 160;
        }
        if (settleAt && now >= settleAt) {
          // A few frames, so the cutaway can fade in or out at the new shot.
          settleAt = 0;
          redrawUntil = now + 700;
        }
        if (!redrawOnce && now > redrawUntil) return;
        redrawOnce = false;
      }
      scene.update(dt, { path: path ? path.current : null, px: pointer.x, py: pointer.y, still: reduced || still, snap: still });
      if (scene.ready && ++frames === 3) setReady(true);
      // Slow frames count too (a machine at 1 fps must trip this); only gaps like a hidden tab are skipped.
      // Held frames (while a picked location builds) don't count.
      if (frames > 3 && !still && !scene.holding && dt < 3 && !probed) {
        probeT += dt;
        probeN++;
        if (scene.prefetchingNow) probeBusy = true;
        if (probeT >= 1.5) {
          const fps = probeN / probeT;
          const busy = probeBusy;
          probeT = 0;
          probeN = 0;
          probeBusy = false;
          if (fps < 28 && scene.stepDown()) {
            // Timed again at the new level.
          } else if (fps >= 28 || !busy) {
            probed = true;
            if (fps < 20) {
              // Settle on the opening shot of the rig: a moment of frames lets the x-ray fade out.
              still = true;
              scene.hold();
              redrawUntil = now + 1500;
              rememberSlow();
            }
          }
        }
      }
      // Soon after the scene is up (at once if the visitor heads for the picker), build the other
      // locations in the background, so picking one swaps it in at once.
      const eager = prefetchNowRef.current;
      if (!prefetched && !still && !small && frames > 3) {
        prefetched = true;
        const more = prefetchRef.current?.filter((e) => e !== envRef.current);
        if (more?.length) {
          const go = () => void scene?.prefetch(more);
          // A second of smooth frames first, for the first impression.
          const idle = () => (window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 2000 }) : go());
          if (eager) go();
          else setTimeout(idle, 1000);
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
      // Low-end or data-saving devices, and ones that were too slow before, keep the poster.
      if (skipLiveScene()) return;
      try {
        // The rock is painted in workers: start them now, so they're up to speed by the time
        // the scene code has loaded and asks for it.
        warmPainters();
        const { Showcase } = await import("./showcase");
        // Building the scene is heavy: let the page finish hydrating and answer input first.
        await new Promise<void>((r) => (window.requestIdleCallback ? window.requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 200)));
        if (disposed) return;
        const t0 = performance.now();
        scene = new Showcase(el, {
          env: envRef.current,
          night: themeNight(),
          quality: small ? "low" : quality,
          onShown: (shown) => {
            // A held still frame needs drawing again to show the new rig.
            redrawUntil = performance.now() + 1500;
            shownRef.current?.(shown);
          },
        });
        sceneRef.current = scene;
        last = performance.now();
        // Building the scene froze the page for a while: this machine gets one frame, not a loop.
        if (last - t0 > 1500) {
          still = true;
          rememberSlow();
        }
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
      sceneRef.current = null;
    };
  }, [path, quality]);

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
