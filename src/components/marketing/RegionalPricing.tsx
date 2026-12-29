import { hasSession } from "@/lib/auth/dal";
import { getRequestCountry } from "@/lib/auth/geo";
import { countryName } from "@/lib/auth/countries";
import { currencyForProvider, providerForCountry } from "@/lib/billing/plans";
import { isPaywallEnabled } from "@/lib/billing/paywall";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { PricingCards } from "./PricingCards";

/** Prices in the visitor's billing currency: naira via Paystack in Nigeria, US dollars via Stripe elsewhere. */
export async function RegionalPricing() {
  const [country, signedIn] = await Promise.all([getRequestCountry(), hasSession()]);
  const provider = providerForCountry(country);
  return (
    <>
      <PricingCards currency={currencyForProvider(provider)} provider={provider} signedIn={signedIn} paywallOn={isPaywallEnabled()} />
      {country && (
        <p className="mt-3 text-center text-[12px] text-ink-3">Showing prices for {countryName(country)}.</p>
      )}
      <TeamCard />
    </>
  );
}

/** Companies, colleges and training providers buy on a quote and invoice. */
export function TeamCard() {
  return (
    <div className="surface-3d mx-auto mt-4 flex max-w-[880px] flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border border-line p-6">
      <span className="icon-3d size-11 shrink-0">
        <Building2 size={19} strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1 basis-72">
        <h3 className="text-[16px] font-semibold text-ink">Teams and training providers</h3>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
          Pro for every seat in your company workspace, with the instructor view. One invoice, paid by bank transfer or purchase
          order.
        </p>
      </div>
      <Link href="/contact?topic=team" className="btn-glass inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold">
        Get a quote
      </Link>
    </div>
  );
}

export function RegionalPricingFallback() {
  return (
    <>
      <PricingCards currency="USD" provider="stripe" signedIn={false} paywallOn={isPaywallEnabled()} />
      <TeamCard />
    </>
  );
}
