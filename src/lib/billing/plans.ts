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

/*
 * Team licences: Pro for every seat in a company workspace, billed yearly on an invoice.
 * Per-seat prices fall with volume. These are list prices for quotes; change them here and the
 * pricing page, its calculator and the contact page follow.
 */
export const TEAM_MIN_SEATS = 5;

export const TEAM_BANDS: { from: number; to: number | null; perSeat: Record<Currency, number> }[] = [
  { from: 5, to: 24, perSeat: { USD: 59, NGN: 49_000 } },
  { from: 25, to: 99, perSeat: { USD: 49, NGN: 40_000 } },
  { from: 100, to: null, perSeat: { USD: 39, NGN: 32_000 } },
];

/** Above this, quotes are agreed case by case (the calculator says "talk to us"). */
export const TEAM_CUSTOM_ABOVE = 500;

/** Yearly list price for a team of `seats`: the whole team is priced at its band's rate. */
export function teamQuote(seats: number, currency: Currency) {
  const n = Math.max(TEAM_MIN_SEATS, Math.floor(seats));
  const band = TEAM_BANDS.find((b) => n >= b.from && (b.to === null || n <= b.to)) ?? TEAM_BANDS[TEAM_BANDS.length - 1];
  const perSeat = band.perSeat[currency];
  const individual = PRO_PRICES.yearly[currency];
  return { seats: n, perSeat, total: perSeat * n, savingPct: Math.round((1 - perSeat / individual) * 100), custom: n > TEAM_CUSTOM_ABOVE };
}

export const TEAM_FEATURES = [
  "Pro for every seat: all courses, exams and certificates",
  "Instructor view with every trainee's scores",
  "Training records as PDF and CSV for audits",
  "One yearly invoice: bank transfer or purchase order",
  "Seats move to new starters when people leave",
];

export const PROVIDER_LABEL: Record<BillingProvider, string> = {
  stripe: "Stripe",
  paystack: "Paystack",
};
