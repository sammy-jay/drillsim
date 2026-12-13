"use client";

import { useActionState, useState } from "react";
import { Lock } from "lucide-react";
import { manageBilling, startCheckout } from "@/app/actions/billing";
import { FeatureList, IntervalToggle, ProPrice } from "@/components/marketing/PricingCards";
import { PRO_FEATURES, PROVIDER_LABEL, type BillingInterval, type BillingProvider, type Currency } from "@/lib/billing/plans";
import { FormMessage, SubmitButton } from "./FormFields";

export function CheckoutPanel({
  provider,
  currency,
  defaultInterval,
}: {
  provider: BillingProvider;
  currency: Currency;
  defaultInterval: BillingInterval;
}) {
  const [interval, setBillingInterval] = useState<BillingInterval>(defaultInterval);
  const [state, action, pending] = useActionState(startCheckout, undefined);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="interval" value={interval} />
      <IntervalToggle value={interval} onChange={setBillingInterval} currency={currency} />
      <ProPrice interval={interval} currency={currency} />
      <FeatureList items={PRO_FEATURES} accent />
      <FormMessage message={state?.message} />
      <div>
        <SubmitButton pending={pending} className="w-full sm:w-auto">
          <Lock size={14} />
          Continue to {PROVIDER_LABEL[provider]} checkout
        </SubmitButton>
        <p className="mt-2 text-[12px] text-ink-3">
          You&apos;ll be taken to {PROVIDER_LABEL[provider]}&apos;s secure page to pay in {currency === "NGN" ? "naira" : "US dollars"}.
          Cancel anytime.
        </p>
      </div>
    </form>
  );
}

export function ManageBillingButton({ provider }: { provider: BillingProvider }) {
  const [state, action, pending] = useActionState(manageBilling, undefined);
  return (
    <form action={action} className="space-y-3">
      <FormMessage message={state?.message} />
      <SubmitButton pending={pending} variant="secondary">
        Manage billing on {PROVIDER_LABEL[provider]}
      </SubmitButton>
    </form>
  );
}
