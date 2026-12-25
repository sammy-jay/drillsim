import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Gauge, Play, ShieldAlert } from "lucide-react";
import { NAV } from "@/lib/nav";
import { NavIcon } from "@/components/shell/NavIcon";
import { RigScene } from "@/components/three/RigScene";
import { Tilt } from "@/components/ui/Tilt";
import { WelcomeStrip, WelcomeStripSkeleton } from "@/components/account/WelcomeStrip";

export const metadata: Metadata = { title: "Dashboard" };

const WORKFLOW = [
  { href: "/pore-pressure", label: "Pore & frac pressure", note: "Mud window" },
  { href: "/casing", label: "Casing design", note: "Seats & grades" },
  { href: "/trajectory", label: "Trajectory", note: "Well path" },
  { href: "/torque-drag", label: "Torque & drag", note: "String loads" },
  { href: "/hydraulics", label: "Hydraulics", note: "ECD & bit" },
  { href: "/cementing", label: "Cementing", note: "Zonal isolation" },
  { href: "/simulator", label: "Drill it", note: "Live rig" },
];

export default function Dashboard() {
  const moduleCount = NAV.reduce((s, g) => s + g.items.length, 0);
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-8 sm:py-10">
      <Suspense fallback={<WelcomeStripSkeleton />}>
        <WelcomeStrip />
      </Suspense>

      {/* hero: a live jack-up drilling ahead */}
      <section className="relative isolate min-h-[520px] overflow-hidden rounded-3xl border border-line shadow-[var(--shadow-3d-lift)]">
        <RigScene env="shallow" night={{ dark: 0.6, light: 0.14 }} className="absolute inset-0 -z-10" />
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,color-mix(in_oklab,var(--canvas)_90%,transparent)_0%,color-mix(in_oklab,var(--canvas)_60%,transparent)_38%,transparent_70%)] max-lg:bg-[linear-gradient(180deg,color-mix(in_oklab,var(--canvas)_85%,transparent)_0%,color-mix(in_oklab,var(--canvas)_55%,transparent)_60%,color-mix(in_oklab,var(--canvas)_85%,transparent)_100%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 rounded-3xl ring-1 ring-inset ring-white/5" />

        <div className="flex min-h-[520px] flex-col justify-between gap-8 px-6 py-9 sm:px-10 sm:py-12">
          <div className="max-w-xl">
            <div className="glass mb-4 inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-accent">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              Live · jack-up drilling ahead
            </div>
            <h1 className="text-[36px] font-semibold leading-[1.04] tracking-tight text-ink [text-shadow:0_2px_24px_var(--canvas)] sm:text-[52px]">
              Drill the well <span className="text-accent">before</span> you drill the well.
            </h1>
            <p className="mt-5 max-w-lg text-[15.5px] leading-relaxed text-ink-2 [text-shadow:0_1px_12px_var(--canvas)]">
              Interactive simulations and design tools for the full well lifecycle. Plan the trajectory, size casing,
              tune hydraulics, then take the brake on a live rig through overpressure, losses and kicks.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/field" className="btn-3d inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold">
                <Play size={16} fill="currentColor" />
                Open Field Life
              </Link>
              <Link href="/simulator" className="btn-glass glass inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-medium">
                <Gauge size={16} />
                Rig simulator
              </Link>
              <Link href="/well-control" className="btn-glass glass inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-medium">
                <ShieldAlert size={16} />
                Kill sheet
              </Link>
            </div>
          </div>

          <dl className="grid max-w-xl grid-cols-3 gap-2">
            {[
              [String(moduleCount), "modules"],
              ["3", "rig types"],
              ["100%", "in your browser"],
            ].map(([v, k]) => (
              <div key={k} className="glass rounded-xl px-4 py-3">
                <dt className="sr-only">{k}</dt>
                <dd className="num text-[24px] font-semibold leading-none text-ink">{v}</dd>
                <dd className="mt-1 text-[12px] text-ink-3">{k}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* workflow */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">The well design workflow</h2>
        <ol className="relative mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <span aria-hidden className="absolute left-[7%] right-[7%] top-[30px] hidden h-px bg-[linear-gradient(90deg,transparent,var(--accent-line),var(--accent-line),transparent)] lg:block" />
          {WORKFLOW.map((w, i) => (
            <li key={w.href} className="relative">
              <Tilt max={9} className="surface-3d group h-full rounded-2xl border border-line hover:border-accent-line">
                <Link href={w.href} className="flex h-full flex-col items-start gap-3 px-3.5 py-3.5">
                  <span className="icon-3d pop num size-8 text-[12px] font-semibold">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-tight text-ink">{w.label}</span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-3">{w.note}</span>
                  </span>
                </Link>
              </Tilt>
            </li>
          ))}
        </ol>
      </section>

      {/* modules */}
      {NAV.map((group) => (
        <section key={group.label} className="mt-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">{group.label}</h2>
            <span className="text-[12px] text-ink-3">{group.items.length} modules</span>
          </div>
          <div className={`grid gap-3 sm:grid-cols-2 ${group.items.length >= 4 ? "xl:grid-cols-3" : ""}`}>
            {group.items.map((item) => (
              <Tilt key={item.href} className="surface-3d group rounded-2xl border border-line hover:border-accent-line">
                <Link href={item.href} className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between">
                    <span className="icon-3d pop size-11">
                      <NavIcon name={item.icon} size={20} strokeWidth={1.8} />
                    </span>
                    <ArrowRight size={16} className="pop-sm text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-accent" />
                  </div>
                  <h3 className="pop-sm mt-4 text-[16px] font-semibold tracking-tight text-ink">{item.title}</h3>
                  <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-ink-2">{item.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {item.tags.map((t) => (
                      <span key={t} className="rounded-md bg-panel-2 px-2 py-0.5 text-[11.5px] font-medium text-ink-3 ring-1 ring-inset ring-line">
                        {t}
                      </span>
                    ))}
                  </div>
                </Link>
              </Tilt>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
