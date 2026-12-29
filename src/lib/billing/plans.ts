/*
 * Plan catalogue shared by the server and the UI.
 *
 * Display prices live here. They must match the prices configured in the provider dashboards:
 *   Stripe   → one recurring Price per interval (USD), ids in STRIPE_PRICE_PRO_MONTHLY / _YEARLY
 *   Paystack → one Plan per interval (NGN), codes in PAYSTACK_PLAN_PRO_MONTHLY / _YEARLY
 */

export type BillingProvider = "stripe" | "paystack";
export type BillingInterval = "monthly" | "yearly";
export type Currency = "USD" | "NGN";
export type PlanId = "free" | "pro";

export const INTERVALS: BillingInterval[] = ["monthly", "yearly"];

export const PRO_PRICES: Record<BillingInterval, Record<Currency, number>> = {
  monthly: { USD: 9, NGN: 7500 },
  yearly: { USD: 79, NGN: 65000 },
};

export function isInterval(value: unknown): value is BillingInterval {
  return value === "monthly" || value === "yearly";
}

/** Nigeria pays through Paystack in naira; everyone else through Stripe in US dollars. */
export function providerForCountry(country: string | null | undefined): BillingProvider {
  return country === "NG" ? "paystack" : "stripe";
}

export function currencyForProvider(provider: BillingProvider): Currency {
  return provider === "paystack" ? "NGN" : "USD";
}

export function formatPrice(amount: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
    currencyDisplay: "narrowSymbol",
  }).format(amount);
}

/** Yearly saving vs paying monthly for 12 months, as a whole percentage. */
export function yearlySavingPct(currency: Currency) {
  const m = PRO_PRICES.monthly[currency] * 12;
  return Math.round(((m - PRO_PRICES.yearly[currency]) / m) * 100);
}

export const FREE_FEATURES = [
  "Every simulator and engineering calculator",
  "Rig training: walk the rig, hazard hunt and kick drill",
  "Company workspaces with the instructor view",
  "Foundation-level courses in the Learning Center",
  "Glossary and spaced-repetition flashcards",
  "Daily drilling report editor",
  "Progress saved to your account on every device",
];

export const PRO_FEATURES = [
  "Everything in Free",
  "All 23 courses, including Intermediate and Advanced",
  "Course exams with a full question bank",
  "Printable learning-path certificates",
  "New modules and courses as they are released",
];

export const PROVIDER_LABEL: Record<BillingProvider, string> = {
  stripe: "Stripe",
  paystack: "Paystack",
};
