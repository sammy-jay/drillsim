import Link from "next/link";
import { ArrowLeft, Lock, Sparkles } from "lucide-react";
import { FeatureList } from "@/components/marketing/PricingCards";
import { PRO_FEATURES } from "@/lib/billing/plans";

export function Paywall({ title, body, backHref, backLabel }: { title: string; body: string; backHref: string; backLabel: string }) {
  return (
    <div className="mx-auto max-w-xl py-10">
      <div className="rounded-2xl border border-accent-line bg-panel p-7 shadow-[var(--shadow-panel)]">
        <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent ring-1 ring-inset ring-accent-line">
          <Lock size={20} />
        </span>
        <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{body}</p>
        <div className="mt-5">
          <FeatureList items={PRO_FEATURES} accent />
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/billing"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[14px] font-semibold text-accent-ink hover:brightness-110"
          >
            <Sparkles size={15} /> Upgrade to Pro
          </Link>
          <Link
            href={backHref}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-panel-2 px-4 text-[14px] font-medium text-ink hover:border-line-strong"
          >
            <ArrowLeft size={15} /> {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
