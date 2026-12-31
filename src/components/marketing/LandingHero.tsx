"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { Env } from "@/lib/field/model";
import { RigScene, type Telemetry } from "@/components/three/RigScene";
import { cn } from "@/components/ui/Panel";

const RIGS: { env: Env; label: string }[] = [
  { env: "onshore", label: "Land rig" },
  { env: "shallow", label: "Jack-up" },
  { env: "deep", label: "Semi-sub" },
];
const ALL_ENVS = RIGS.map((r) => r.env);

/** Opacity of a chapter shown between a..b (fading in) and c..d (fading out). */
function windowOf(p: number, a: number, b: number, c: number, d: number) {
  const inn = b > a ? (p - a) / (b - a) : 1;
  const out = d > c ? (d - p) / (d - c) : 1;
  return Math.max(0, Math.min(1, inn, out));
}

/**
 * Landing hero: a live rig fills the screen. Scrolling flies the camera from the drill floor out
 * to the whole well and down to the bit while three short chapters of copy take turns.
 */
export function LandingHero() {
  const track = useRef<HTMLElement>(null);
  const path = useRef(0);
  const ch1 = useRef<HTMLDivElement>(null);
  const ch2 = useRef<HTMLDivElement>(null);
  const ch3 = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const tel = useRef<Record<string, HTMLSpanElement | null>>({});
  const [env, setEnv] = useState<Env>("onshore");
  // The rig on screen: it lags `env` while a newly picked one is getting ready.
  const [shown, setShown] = useState<Env>("onshore");
  // The pointer or keyboard reached the rig picker: build the other rigs now, not later.
  const [eager, setEager] = useState(false);

  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const el = track.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const room = Math.max(1, r.height - window.innerHeight);
      const p = Math.max(0, Math.min(1, -r.top / room));
      path.current = Math.max(0, Math.min(1, (p - 0.06) / 0.8));
      const set = (n: HTMLElement | null, o: number, lift: number) => {
        if (!n) return;
        n.style.opacity = o.toFixed(3);
        n.style.transform = `translate3d(0, ${((1 - o) * lift).toFixed(1)}px, 0)`;
        n.style.pointerEvents = o > 0.5 ? "auto" : "none";
        n.style.visibility = o < 0.01 ? "hidden" : "visible";
      };
      set(ch1.current, windowOf(p, 0, 0, 0.1, 0.24), -40);
      set(ch2.current, windowOf(p, 0.26, 0.36, 0.52, 0.62), 40);
      set(ch3.current, windowOf(p, 0.7, 0.82, 1, 1), 40);
      if (cue.current) cue.current.style.opacity = String(Math.max(0, 1 - p * 12));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  function onTelemetry(t: Telemetry) {
    const put = (k: string, v: string) => {
      const n = tel.current[k];
      if (n && n.textContent !== v) n.textContent = v;
    };
    put("depth", Math.round(t.depth).toLocaleString("en-US"));
    put("rpm", String(Math.round(t.rpm + Math.sin(t.depth) * 2)));
    put("wob", (t.wob + Math.sin(t.depth * 0.7) * 0.6).toFixed(1));
    put("flow", String(Math.round(t.flow)));
    put("mw", t.mw.toFixed(1));
  }

  const slot = (k: string) => (n: HTMLSpanElement | null) => {
    tel.current[k] = n;
  };

  return (
    <section ref={track} className="relative -mt-16 h-[260svh]" aria-label="DrillSim">
      <div className="sticky top-0 h-svh overflow-hidden">
        <RigScene
          env={env}
          prefetch={ALL_ENVS}
          prefetchNow={eager}
          onEnvShown={setShown}
          path={path}
          onTelemetry={onTelemetry}
          night={{ dark: 0.58, light: 0.1 }}
          className="absolute inset-0"
        />

        {/* Legibility: a wash behind the copy, and a fade into the page below. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklab,var(--canvas)_88%,transparent)_0%,color-mix(in_oklab,var(--canvas)_55%,transparent)_34%,transparent_62%)] max-md:bg-[linear-gradient(180deg,color-mix(in_oklab,var(--canvas)_75%,transparent)_0%,color-mix(in_oklab,var(--canvas)_35%,transparent)_55%,color-mix(in_oklab,var(--canvas)_80%,transparent)_100%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-canvas/80 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas to-transparent" />

        <div className="relative mx-auto h-full w-full max-w-[1240px] px-4 sm:px-8">
          {/* 1: the pitch */}
          <div ref={ch1} className="absolute inset-x-4 top-[18svh] max-w-[620px] sm:inset-x-8 sm:top-[22svh]">
            <div className="glass mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-accent">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              3D rig simulator · free demo
            </div>
            <h1 className="text-[42px] font-semibold leading-[1.02] tracking-tight text-ink [text-shadow:0_2px_30px_var(--canvas)] sm:text-[64px]">
              Learn to drill a well <span className="text-accent">by drilling one.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2 [text-shadow:0_1px_16px_var(--canvas)] sm:text-[17px]">
              Guided courses from the basics to well control, scored rig drills and the engineering tools to plan a
              well: take the brake on a live rig, shut in a kick, size casing and run a field from seismic to first oil.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="btn-3d inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[14.5px] font-semibold">
                Start learning free <ArrowRight size={16} />
              </Link>
              <Link href="/demo" className="btn-glass glass inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[14.5px] font-medium">
                Try the 3D demo
              </Link>
            </div>
            <p className="mt-4 text-[12.5px] text-ink-3">Free account · No card required · Demo needs no sign-up</p>
          </div>

          {/* 2: the whole well */}
          <div ref={ch2} className="invisible absolute inset-x-4 top-[20svh] opacity-0 sm:inset-x-8 md:left-auto md:right-8 md:max-w-[440px]">
            <div className="glass rounded-2xl p-6">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">One live model</div>
              <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[30px]">Every formation. Every casing string.</h2>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">
                The rig, the cellar and the well beneath it are one simulation. Casing shoes, mud, cuttings and the bit sit
                exactly where the physics puts them, on land, on the shelf or in deep water.
              </p>
              <dl className="mt-5 grid grid-cols-3 gap-2">
                {[
                  ["Hole", '12-1/4"'],
                  ["Last shoe", '13-3/8"'],
                  ["Wells / pad", "4"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-line bg-panel-2/70 px-3 py-2.5">
                    <dt className="text-[11px] text-ink-3">{k}</dt>
                    <dd className="num mt-0.5 text-[17px] font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* 3: at the bit */}
          <div ref={ch3} className="invisible absolute inset-x-4 bottom-[14svh] opacity-0 sm:inset-x-8 md:max-w-[560px]">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">At the bit, right now</div>
            <h2 className="text-[30px] font-semibold leading-tight tracking-tight text-ink [text-shadow:0_2px_24px_var(--canvas)] sm:text-[40px]">
              Feel the well through the numbers.
            </h2>
            <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["depth", "Bit depth", "ft MD"],
                ["rpm", "Rotary", "rpm"],
                ["wob", "WOB", "klbf"],
                ["flow", "Flow in", "gpm"],
              ].map(([k, label, unit]) => (
                <div key={k} className="glass rounded-xl px-3.5 py-3">
                  <dt className="flex items-center gap-1.5 text-[11px] text-ink-3">
                    <span className="size-1.5 animate-pulse rounded-full bg-good" />
                    {label}
                  </dt>
                  <dd className="mt-1 flex items-baseline gap-1">
                    <span ref={slot(k)} className="num text-[19px] font-semibold text-ink">
                      –
                    </span>
                    <span className="text-[11px] text-ink-3">{unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/register" className="btn-3d inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold">
                Take the brake <ArrowRight size={16} />
              </Link>
            </div>
          </div>

          {/* Rig picker */}
          <div className="absolute bottom-6 right-4 flex items-center gap-1 sm:right-8">
            <div
              className="glass flex rounded-xl p-1"
              role="group"
              aria-label="Rig type"
              onPointerEnter={() => setEager(true)}
              onFocus={() => setEager(true)}
            >
              {RIGS.map((r) => {
                const loading = env === r.env && shown !== r.env;
                return (
                  <button
                    key={r.env}
                    type="button"
                    aria-pressed={env === r.env}
                    aria-busy={loading || undefined}
                    onClick={() => setEnv(r.env)}
                    className={cn(
                      "relative rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition",
                      env === r.env ? "bg-accent text-accent-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]" : "text-ink-2 hover:text-ink",
                    )}
                  >
                    {r.label}
                    {loading && <span aria-hidden className="absolute inset-x-2 bottom-0.5 h-0.5 animate-pulse rounded-full bg-accent-ink/70" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div ref={cue} className="pointer-events-none absolute bottom-7 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-[11.5px] font-medium text-ink-3 md:flex">
            Scroll to go downhole
            <ChevronDown size={16} className="animate-bounce" />
          </div>
        </div>
      </div>
    </section>
  );
}
