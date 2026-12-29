import Link from "next/link";
import type { ReactNode } from "react";
import { COMPANY, LEGAL_UPDATED } from "@/lib/site/company";

/* Building blocks for the terms, privacy and refund pages: plain, readable long-form text. */

export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-16 sm:px-8">
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Legal</div>
      <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-ink sm:text-[40px]">{title}</h1>
      <p className="mt-2 text-[13px] text-ink-3">Last updated {LEGAL_UPDATED}</p>
      <div className="mt-6 text-[15px] leading-relaxed text-ink-2">{intro}</div>
      <div className="mt-10 space-y-10">{children}</div>
      <nav aria-label="Legal pages" className="mt-14 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-[13.5px]">
        <Link href="/terms" className="text-ink-2 hover:text-ink">Terms of Service</Link>
        <Link href="/privacy" className="text-ink-2 hover:text-ink">Privacy Policy</Link>
        <Link href="/refunds" className="text-ink-2 hover:text-ink">Refund Policy</Link>
        <Link href="/contact" className="text-ink-2 hover:text-ink">Contact us</Link>
      </nav>
    </div>
  );
}

export function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[19px] font-semibold tracking-tight text-ink">
        <span className="num mr-2 text-ink-3">{n}.</span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-3">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

/** "email us at x" when an address is configured, otherwise a link to the contact form. */
export function ContactLine({ topic }: { topic?: string }) {
  return COMPANY.email ? (
    <>
      email{" "}
      <a href={`mailto:${COMPANY.email}`} className="text-accent hover:underline">
        {COMPANY.email}
      </a>{" "}
      or use our{" "}
      <Link href={topic ? `/contact?topic=${topic}` : "/contact"} className="text-accent hover:underline">
        contact form
      </Link>
    </>
  ) : (
    <>
      use our{" "}
      <Link href={topic ? `/contact?topic=${topic}` : "/contact"} className="text-accent hover:underline">
        contact form
      </Link>
    </>
  );
}

export const who = () => (COMPANY.legalName === "DrillSim" ? "DrillSim" : `${COMPANY.legalName} (“DrillSim”)`);
