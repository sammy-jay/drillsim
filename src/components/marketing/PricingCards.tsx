"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { Segmented } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { Tilt } from "@/components/ui/Tilt";
import {
  FREE_FEATURES,
  PRO_FEATURES,
  PRO_PRICES,
  PROVIDER_LABEL,
  formatPrice,
  yearlySavingPct,
  type BillingInterval,
  type BillingProvider,
  type Currency,
} from "@/lib/billing/plans";

export function FeatureList({ items, accent = false }: { items: string[]; accent?: boolean }) {
  return (
    <ul className="space-y-2.5">
      {items.map((f) => (
        <li key={f} className="flex gap-2.5 text-[13.5px] leading-snug text-ink-2">
          <Check size={15} className={cn("mt-0.5 shrink-0", accent ? "text-accent" : "text-good")} />
          {f}
        </li>
      ))}
    </ul>
  );
}

export function IntervalToggle({ value, onChange, currency }: { value: BillingInterval; onChange: (v: BillingInterval) => void; currency: Currency }) {
  return (
    <Segmented<BillingInterval>
      value={value}
      onChange={onChange}
      options={[
        { value: "monthly", label: "Monthly" },
        { value: "yearly", label: `Yearly · save ${yearlySavingPct(currency)}%` },
      ]}
    />
  );
}

export function ProPrice({ interval, currency }: { interval: BillingInterval; currency: Currency }) {
  const amount = PRO_PRICES[interval][currency];
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="num text-[38px] font-semibold leading-none tracking-tight text-ink">{formatPrice(amount, currency)}</span>
      <span className="text-[13px] text-ink-3">/ {interval === "yearly" ? "year" : "month"}</span>
    </div>
  );
}

const btn = "inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg text-[14px] font-semibold transition";

export function PricingCards({
  currency,
  provider,
  signedIn,
  paywallOn,
}: {
  currency: Currency;
  provider: BillingProvider;
  signedIn: boolean;
  paywallOn: boolean;
}) {
  const [interval, setBillingInterval] = useState<BillingInterval>("yearly");
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
        <IntervalToggle value={interval} onChange={setBillingInterval} currency={currency} />
      </div>
      <div className="mx-auto grid max-w-[880px] gap-4 md:grid-cols-2">
        <Tilt max={4} className="flex flex-col rounded-2xl border border-line bg-panel surface-3d p-6">
          <h3 className="text-[16px] font-semibold text-ink">Free</h3>
          <p className="mt-1 text-[13px] text-ink-3">Everything you need to start learning and practising.</p>
          <div className="mt-5 flex items-baseline gap-1.5">
            <span className="num text-[38px] font-semibold leading-none tracking-tight text-ink">{formatPrice(0, currency)}</span>
            <span className="text-[13px] text-ink-3">forever</span>
          </div>
          <div className="mt-6 flex-1">
            <FeatureList items={FREE_FEATURES} />
          </div>
          <Link href={signedIn ? "/dashboard" : "/register"} className={cn(btn, "btn-glass mt-7")}>
            {signedIn ? "Open dashboard" : "Create a free account"}
          </Link>
        </Tilt>

        <Tilt max={4} className="surface-3d flex flex-col rounded-2xl border border-accent-line bg-panel p-6 [--card-shadow:0_0_0_1px_var(--accent-line),inset_0_1px_0_var(--surface-edge),0_24px_60px_-28px_var(--accent)]">
          <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-accent-ink">
            <Sparkles size={12} /> Pro
          </span>
          <h3 className="text-[16px] font-semibold text-ink">DrillSim Pro</h3>
          <p className="mt-1 text-[13px] text-ink-3">The full curriculum, exams and certificates.</p>
          <div className="mt-5">
            <ProPrice interval={interval} currency={currency} />
          </div>
          <div className="mt-6 flex-1">
            <FeatureList items={PRO_FEATURES} accent />
          </div>
          <Link
            href={signedIn ? `/billing?interval=${interval}` : `/register?next=${encodeURIComponent("/billing")}`}
            className={cn(btn, "btn-3d mt-7")}
          >
            {signedIn ? "Upgrade to Pro" : "Start with a free account"}
          </Link>
          <p className="mt-3 text-center text-[11.5px] text-ink-3">
            Billed in {currency === "NGN" ? "naira" : "US dollars"} through {PROVIDER_LABEL[provider]}. Cancel anytime.
          </p>
        </Tilt>
      </div>
      {!paywallOn && (
        <p className="mx-auto mt-6 max-w-xl text-center text-[13px] text-ink-3">
          Early access: every course, exam and certificate is currently unlocked for all accounts.
        </p>
      )}
    </div>
  );
}
