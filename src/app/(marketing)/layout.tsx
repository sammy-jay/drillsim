import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { HeaderAuth, HeaderAuthGuest } from "@/components/marketing/HeaderAuth";
import { Backdrop } from "@/components/ui/Backdrop";

const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#field-life", label: "Field Life" },
  { href: "/#learning", label: "Learning" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Backdrop />
      <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/55 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center gap-6 px-4 sm:px-8">
          <Link href="/" aria-label="DrillSim home" className="shrink-0">
            <Logo />
          </Link>
          <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 text-[13.5px] text-ink-2 transition hover:bg-panel-2 hover:text-ink">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:block">
              <ThemeToggle compact />
            </div>
            <Suspense fallback={<HeaderAuthGuest />}>
              <HeaderAuth />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line">
        <div className="mx-auto grid w-full max-w-[1240px] gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-8">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-ink-3">
              Drilling engineering simulators and a structured learning center for students, graduates and working
              engineers. An educational tool: verify results against company standards before operational use.
            </p>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Product</div>
            <ul className="mt-3 space-y-2 text-[13.5px]">
              <li><Link className="text-ink-2 hover:text-ink" href="/#features">Simulators</Link></li>
              <li><Link className="text-ink-2 hover:text-ink" href="/#learning">Learning Center</Link></li>
              <li><Link className="text-ink-2 hover:text-ink" href="/pricing">Pricing</Link></li>
            </ul>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Account</div>
            <ul className="mt-3 space-y-2 text-[13.5px]">
              <li><Link className="text-ink-2 hover:text-ink" href="/login">Log in</Link></li>
              <li><Link className="text-ink-2 hover:text-ink" href="/register">Create an account</Link></li>
              <li><Link className="text-ink-2 hover:text-ink" href="/dashboard">Dashboard</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line py-4 text-center text-[12px] text-ink-3">DrillSim · Built for the drill floor and the classroom</div>
      </footer>
    </div>
  );
}
