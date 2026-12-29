import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { RigScene } from "@/components/three/RigScene";
import { Backdrop } from "@/components/ui/Backdrop";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { TOTALS } from "@/lib/learn/catalog";

const POINTS = [
  "Live rig simulator, kill sheets, hydraulics and casing design",
  `${TOTALS.courses} beginner-friendly courses with quizzes and exams`,
  "Progress saved to your account on every device",
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <Backdrop />
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="DrillSim home">
            <Logo />
          </Link>
          <ThemeToggle compact />
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10">
          <div className="surface-3d rounded-3xl border border-line p-7 sm:p-9">{children}</div>
        </div>
        <p className="text-center text-[11.5px] text-ink-3">
          An educational engineering tool. Verify results against company standards before operational use.{" "}
          <Link href="/terms" className="underline hover:text-ink">Terms</Link> ·{" "}
          <Link href="/privacy" className="underline hover:text-ink">Privacy</Link> ·{" "}
          <Link href="/contact" className="underline hover:text-ink">Contact</Link>
        </p>
      </div>

      <aside className="sticky top-0 hidden h-dvh overflow-hidden border-l border-line lg:block">
        <RigScene env="deep" night={{ dark: 0.9, light: 0.3 }} className="absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,color-mix(in_oklab,var(--canvas)_85%,transparent)_100%)]" />
        <div className="relative flex h-full flex-col justify-end p-10">
          <div className="glass rounded-2xl p-6">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
              <span className="size-1.5 animate-pulse rounded-full bg-good" /> Live · semi-sub in 4,500 ft of water
            </div>
            <p className="text-[19px] font-semibold leading-snug tracking-tight text-ink">
              Learn the engineering. Then drill the well.
            </p>
            <ul className="mt-4 space-y-2.5">
              {POINTS.map((p) => (
                <li key={p} className="flex gap-2.5 text-[13.5px] text-ink-2">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
