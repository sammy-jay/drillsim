import type { Metadata } from "next";
import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Stat";
import { CheckoutPanel, ManageBillingButton } from "@/components/account/BillingForms";
import { FeatureList } from "@/components/marketing/PricingCards";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { requireUser } from "@/lib/auth/dal";
import { getRequestCountry } from "@/lib/auth/geo";
import { countryName } from "@/lib/auth/countries";
import { isPaywallEnabled } from "@/lib/billing/paywall";
import { FREE_FEATURES, PROVIDER_LABEL, currencyForProvider, isInterval, providerForCountry } from "@/lib/billing/plans";
import type { SessionUser } from "@/lib/auth/types";

export const metadata: Metadata = { title: "Plan & billing" };

const FLASH: Record<string, { status: "good" | "info" | "warning"; title: string; body: string }> = {
  success: { status: "good", title: "Welcome to DrillSim Pro", body: "Your payment went through and Pro is now active on your account." },
  pending: {
    status: "info",
    title: "Payment received, confirming",
    body: "The payment provider is still confirming your subscription. This usually takes a few seconds; refresh the page shortly.",
  },
  failed: { status: "warning", title: "Payment not completed", body: "The payment didn't go through and you have not been charged. You can try again below." },
  cancelled: { status: "info", title: "Checkout cancelled", body: "No payment was taken. You can upgrade whenever you're ready." },
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function statusLine(sub: NonNullable<SessionUser["subscription"]>, plan: SessionUser["plan"]) {
  const end = sub.currentPeriodEnd ? fmtDate(sub.currentPeriodEnd) : null;
  if (plan === "pro" && sub.status === "past_due") return `Your last renewal payment failed. Update your payment method to keep Pro${end ? ` beyond ${end}` : ""}.`;
  if (plan === "pro" && (sub.cancelAtPeriodEnd || sub.status === "canceled")) return end ? `Cancelled. Pro stays active until ${end}.` : "Cancelled.";
  if (plan === "pro") return end ? `Renews on ${end}${sub.interval ? `, billed ${sub.interval}` : ""}.` : "Active.";
  return end ? `Your Pro subscription ended on ${end}.` : "Your Pro subscription is not active.";
}

async function BillingContent({ searchParams }: { searchParams: PageProps<"/billing">["searchParams"] }) {
  const [user, sp, detected] = await Promise.all([requireUser("/billing"), searchParams, getRequestCountry()]);
  const country = detected ?? user.country;
  const provider = providerForCountry(country);
  const currency = currencyForProvider(provider);
  const flash = typeof sp.checkout === "string" ? FLASH[sp.checkout] : undefined;
  const interval = isInterval(sp.interval) ? sp.interval : "yearly";
  const sub = user.subscription;

  return (
    <div className="space-y-4">
      {flash && (
        <Callout status={flash.status} title={flash.title}>
          {flash.body}
        </Callout>
      )}
      {!isPaywallEnabled() && user.plan !== "pro" && (
        <Callout status="info" title="Early access">
          Every course, exam and certificate is unlocked for all accounts right now. Upgrading supports development and
          keeps Pro for you when the paywall turns on.
        </Callout>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Panel title="Current plan">
          <div className="flex items-center gap-3">
            <span className="text-[24px] font-semibold tracking-tight text-ink">{user.plan === "pro" ? "DrillSim Pro" : "Free"}</span>
            {user.plan === "pro" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold uppercase text-accent-ink">
                <Sparkles size={11} /> Pro
              </span>
            )}
          </div>
          {user.team && (
            <p className="mt-2 text-[13.5px] text-ink-2">
              Through the team licence of <span className="font-medium text-ink">{user.team.name}</span>, until {fmtDate(user.team.until)}.
            </p>
          )}
          {sub ? (
            <p className="mt-2 text-[13.5px] text-ink-2">
              {statusLine(sub, user.plan)} Billed through {PROVIDER_LABEL[sub.provider]}.
            </p>
          ) : user.team ? null : (
            <p className="mt-2 text-[13.5px] text-ink-2">Free forever. No card on file.</p>
          )}
          <div className="mt-5">
            <FeatureList items={user.plan === "pro" ? ["Everything in DrillSim Pro is unlocked"] : FREE_FEATURES} />
          </div>
          {sub && (sub.provider === "stripe" || sub.status !== "canceled") && (
            <div className="mt-6">
              <ManageBillingButton provider={sub.provider} />
            </div>
          )}
        </Panel>

        {user.plan !== "pro" && (
          <Panel title="Upgrade to Pro" subtitle={country ? `Billing region: ${countryName(country)}` : "Billing region: international"}>
            <CheckoutPanel provider={provider} currency={currency} defaultInterval={interval} />
          </Panel>
        )}
      </div>
    </div>
  );
}

export default function BillingPage({ searchParams }: PageProps<"/billing">) {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Account"
        title="Plan & billing"
        description="Payments in Nigeria are processed in naira by Paystack. Everywhere else, in US dollars by Stripe."
      />
      <Suspense
        fallback={
          <Panel title="Current plan">
            <AuthFormSkeleton fields={2} />
          </Panel>
        }
      >
        <BillingContent searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}
