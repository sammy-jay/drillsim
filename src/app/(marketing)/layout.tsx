import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { HeaderAuth, HeaderAuthGuest } from "@/components/marketing/HeaderAuth";
import { Backdrop } from "@/components/ui/Backdrop";

/** `wide` links only show on large screens, so the header never wraps on tablets. */
const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#field-life", label: "Field Life", wide: true },
  { href: "/#training", label: "Training" },
  { href: "/#learning", label: "Learning" },
  { href: "/#teams", label: "Teams" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ", wide: true },
];

const FOOTER: { title: string; links: [string, string][] }[] = [
  {
    title: "Product",
    links: [
      ["/#features", "Simulators & tools"],
      ["/#training", "Rig training"],
      ["/#learning", "Learning Center"],
      ["/demo", "Field Life demo"],
      ["/verify", "Check a certificate"],
    ],
  },
  {
    title: "Teams",
    links: [
      ["/#teams", "Company workspaces"],
      ["/contact?topic=team", "Get a team quote"],
      ["/for-training-managers", "For training managers"],
      ["/pricing", "Pricing"],
      ["/#faq", "FAQ"],
    ],
  },
  {
    title: "Company",
    links: [
      ["/contact", "Contact us"],
      ["/terms", "Terms of Service"],
      ["/privacy", "Privacy Policy"],
      ["/refunds", "Refund Policy"],
    ],
  },
  {
    title: "Account",
    links: [
      ["/login", "Log in"],
      ["/register", "Create an account"],
      ["/dashboard", "Dashboard"],
    ],
  },
];

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Backdrop />
      <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/55 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center gap-6 px-4 sm:px-8">
          <Link href="/" aria-label="DrillSim home" className="shrink-0">
            <Logo />
          </Link>
          <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-md px-3 py-1.5 text-[13.5px] text-ink-2 transition hover:bg-panel-2 hover:text-ink ${l.wide ? "hidden lg:block" : ""}`}
              >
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
        <div className="mx-auto grid w-full max-w-[1240px] gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr] sm:px-8">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-ink-3">
              Drilling engineering simulators, scored rig drills and a structured learning center for students,
              graduates, rig crews and the people who train them.
            </p>
          </div>
          {FOOTER.map((col) => (
            <div key={col.title}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">{col.title}</div>
              <ul className="mt-3 space-y-2 text-[13.5px]">
                {col.links.map(([href, label]) => (
                  <li key={href}>
                    <Link className="text-ink-2 hover:text-ink" href={href}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-line">
          <p className="mx-auto w-full max-w-[1240px] px-4 py-4 text-[12px] leading-relaxed text-ink-3 sm:px-8">
            DrillSim is an educational tool for preparation and refresher practice. It complements accredited
            well-control certification and does not replace it. Models are simplified industry methods with
            representative data: verify against company standards and qualified engineering software before
            operational use.
          </p>
        </div>
      </footer>
    </div>
  );
}
