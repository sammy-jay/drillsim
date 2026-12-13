import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { WellHero } from "@/components/home/WellHero";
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
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="DrillSim home">
            <Logo />
          </Link>
          <ThemeToggle compact />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-center text-[11.5px] text-ink-3">
          An educational engineering tool. Verify results against company standards before operational use.
        </p>
      </div>

      <aside className="sticky top-0 hidden h-dvh overflow-hidden border-l border-line bg-panel lg:block">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_60%_at_60%_30%,var(--accent-soft),transparent_70%)]" />
        <div className="relative flex h-full flex-col p-10">
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0">
              <WellHero />
            </div>
          </div>
          <div className="mt-6 rounded-xl border border-line bg-panel/90 p-6 backdrop-blur">
            <p className="text-[18px] font-semibold leading-snug tracking-tight text-ink">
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
