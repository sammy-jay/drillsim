import { hasSession } from "@/lib/auth/dal";
import { getRequestCountry } from "@/lib/auth/geo";
import { countryName } from "@/lib/auth/countries";
import { currencyForProvider, providerForCountry } from "@/lib/billing/plans";
import { isPaywallEnabled } from "@/lib/billing/paywall";
import { TeamPricing } from "./TeamPricing";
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
      <TeamPricing currency={currencyForProvider(provider)} />
    </>
  );
}

export function RegionalPricingFallback() {
  return (
    <>
      <PricingCards currency="USD" provider="stripe" signedIn={false} paywallOn={isPaywallEnabled()} />
      <TeamPricing currency="USD" />
    </>
  );
}
