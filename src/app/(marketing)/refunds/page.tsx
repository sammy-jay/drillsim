import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List, Section } from "@/components/marketing/Legal";

export const metadata: Metadata = { title: "Refund Policy", description: "Cancelling DrillSim Pro, refunds and team licences." };

/* Draft wording: the refund windows are business decisions; confirm them before launch. */
export default function RefundsPage() {
  return (
    <LegalPage
      title="Refund Policy"
      intro={<p>We want you to be happy with DrillSim Pro. This page explains how cancelling works and when you can get your money back.</p>}
    >
      <Section n={1} title="Cancelling">
        <p>
          Cancel at any time from the <Link href="/billing" className="text-accent hover:underline">Billing page</Link>. You won&apos;t
          be charged again, and you keep Pro until the end of the period you have already paid for. Your progress stays on your
          account on the Free plan.
        </p>
      </Section>

      <Section n={2} title="14-day money-back guarantee">
        <p>
          If DrillSim Pro isn&apos;t right for you, ask for a refund within 14 days of your first Pro payment, monthly or yearly, and
          we will refund it in full. No questions asked.
        </p>
      </Section>

      <Section n={3} title="Renewals">
        <List
          items={[
            "Yearly plans: if you forgot to cancel, ask within 7 days of the renewal date and we will refund that renewal.",
            "Monthly plans: renewals are not refunded, but you can cancel at any time so you aren't charged again.",
          ]}
        />
      </Section>

      <Section n={4} title="Mistakes">
        <p>If you were charged twice, charged after cancelling, or charged the wrong amount, we will always refund the difference.</p>
      </Section>

      <Section n={5} title="Team licences">
        <p>
          Team licences follow the terms on the quote. Once a licence is active, unused seats are not refunded unless the quote
          says otherwise, but you can ask us to change the number of seats at your next renewal.
        </p>
      </Section>

      <Section n={6} title="Deleting your account">
        <p>
          Deleting your account cancels its subscription straight away. If you are due a refund under this policy, ask for it
          before you delete the account, so we can find the payment.
        </p>
      </Section>

      <Section n={7} title="How to ask">
        <p>
          <ContactLine topic="billing" /> from the email address on your account. Refunds go back to the card or account you paid
          with, through Stripe or Paystack, and usually arrive within 5 to 10 working days.
        </p>
        <p>This policy does not affect any rights you have under consumer law where you live.</p>
      </Section>
    </LegalPage>
  );
}
