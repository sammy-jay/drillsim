import type { Metadata } from "next";
import { Suspense } from "react";
import { CreditCard, Globe2, RefreshCcw, ShieldCheck } from "lucide-react";
import { RegionalPricing, RegionalPricingFallback } from "@/components/marketing/RegionalPricing";

export const metadata: Metadata = {
  title: "Pricing",
  description: "DrillSim is free to start. Pro unlocks every course, exam and certificate. Billed in naira via Paystack in Nigeria, or US dollars via Stripe.",
};

const NOTES = [
  {
    icon: Globe2,
    title: "Local billing",
    body: "In Nigeria you pay in naira through Paystack: card, bank transfer or USSD. Everywhere else you pay in US dollars through Stripe.",
  },
  {
    icon: ShieldCheck,
    title: "Secure checkout",
    body: "Payment is taken on the provider's hosted checkout page. DrillSim never sees or stores your card details.",
  },
  {
    icon: RefreshCcw,
    title: "Cancel anytime",
    body: "Cancel from the Billing page. You keep Pro until the end of the period you have paid for.",
  },
  {
    icon: CreditCard,
    title: "Your progress is yours",
    body: "Free or Pro, your lessons, scores, reports and plots stay saved on your account.",
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-16 sm:px-8">
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Pricing</div>
        <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-ink sm:text-[44px]">Simple plans for every stage</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-ink-2">
          Every simulator and the foundation courses are free. Pro adds the full curriculum, exams and certificates.
        </p>
      </div>

      <Suspense fallback={<RegionalPricingFallback />}>
        <RegionalPricing />
      </Suspense>

      <div className="mx-auto mt-16 grid max-w-[1040px] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {NOTES.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-2xl border border-line bg-panel surface-3d p-5">
            <span className="icon-3d size-10">
              <Icon size={18} strokeWidth={1.8} />
            </span>
            <h2 className="mt-3 text-[14.5px] font-semibold text-ink">{title}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
