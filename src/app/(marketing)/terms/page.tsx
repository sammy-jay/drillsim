import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List, Section, who } from "@/components/marketing/Legal";
import { COMPANY } from "@/lib/site/company";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using DrillSim, its courses, simulators and company workspaces." };

/* Draft wording: have it reviewed by a lawyer before relying on it. */
export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={
        <p>
          These terms cover your use of DrillSim: the website, the Learning Center, the simulators and engineering tools, rig
          training and company workspaces.
          {COMPANY.legalName !== "DrillSim" && ` DrillSim is run by ${who()}${COMPANY.address ? `, ${COMPANY.address}` : ""}.`} By
          creating an account or using DrillSim you agree to these terms.
        </p>
      }
    >
      <Section n={1} title="Your account">
        <List
          items={[
            "You must be at least 16 years old. If you are under 18, you need permission from a parent or guardian.",
            "Give your real name and an email address you can receive mail at. Your name appears on certificates.",
            "Keep your password to yourself. An account is for one person: sharing a login, or one seat on a team licence between several people, is not allowed.",
            "Tell us straight away if you think someone else has used your account.",
          ]}
        />
      </Section>

      <Section n={2} title="Training, not operational advice">
        <p>
          DrillSim is an educational tool. Its models are simplified industry methods with representative data. Do not use its
          results to plan, run or approve operations on a real well: verify against your company&apos;s standards and qualified
          engineering software, and follow your company&apos;s procedures.
        </p>
        <p>
          DrillSim is preparation and refresher practice. It is not an accredited well-control or drilling qualification and does
          not replace IWCF, IADC or any other accredited certification. DrillSim certificates show that you completed DrillSim
          courses, nothing more.
        </p>
      </Section>

      <Section n={3} title="Plans and payment">
        <List
          items={[
            "The Free plan costs nothing. DrillSim Pro is a subscription billed monthly or yearly at the price shown when you subscribe.",
            "Subscriptions renew automatically until you cancel. You can cancel at any time from the Billing page; you keep Pro until the end of the period you have paid for.",
            "Payments are taken by Stripe (in US dollars) or Paystack (in naira, in Nigeria). We never see or store your full card details.",
            "If we change the price of Pro, we will tell you at least 30 days before it applies to your next renewal.",
            "Team licences for companies, colleges and training providers are sold on a quote and invoice. The quote sets the number of seats, the period and the price. Seats go to workspace members in the order they joined.",
          ]}
        />
        <p>
          Refunds are covered by our <Link href="/refunds" className="text-accent hover:underline">Refund Policy</Link>.
        </p>
      </Section>

      <Section n={4} title="Company workspaces">
        <List
          items={[
            "A workspace owner invites people with a link. Owners and admins can see each member's name, email address, training scores and when they last practised. By joining a workspace you agree to share this with them.",
            "Wells, surveys, logs and other files added to a workspace are visible to every member. Only upload data you have the right to share, and follow your company's rules on confidential data.",
            "The owner is responsible for who they invite and for removing people who should no longer have access.",
          ]}
        />
      </Section>

      <Section n={5} title="Your content">
        <p>
          You own what you create or upload: reports, well data, plots and projects. You give us permission to store, process and
          display it only so we can run DrillSim for you and the people you share it with. We do not sell it or use it to train
          third-party AI models.
        </p>
      </Section>

      <Section n={6} title="Acceptable use">
        <p>Do not:</p>
        <List
          items={[
            "break into, overload or interfere with DrillSim, or get around its limits or paywall;",
            "copy, resell or republish the courses, questions or other content, or use automated tools to download it;",
            "upload anything unlawful, harmful, or that you don't have the right to share;",
            "use DrillSim to harass, mislead or impersonate anyone.",
          ]}
        />
      </Section>

      <Section n={7} title="Our content">
        <p>
          The courses, questions, simulators, software, 3D scenes and the DrillSim name and logo belong to us or our licensors. Your
          account gives you a personal, non-transferable right to use them while your account is open and, for Pro content, while
          your plan is active.
        </p>
      </Section>

      <Section n={8} title="Changes and availability">
        <p>
          We improve DrillSim all the time and may add, change or remove features. We aim to keep it available but cannot promise
          it will always be uninterrupted or error-free. We will give reasonable notice before removing a paid feature you rely on.
        </p>
      </Section>

      <Section n={9} title="Ending your account">
        <p>
          You can delete your account at any time from the Account page. We may suspend or close an account that breaks these
          terms; where it is fair to do so, we will tell you first and give you a chance to put things right.
        </p>
      </Section>

      <Section n={10} title="Liability">
        <p>
          DrillSim is provided “as is”. To the extent the law allows, we are not liable for indirect or consequential loss, or for
          any decision made on a real well using DrillSim results. Our total liability to you is limited to the amount you paid us
          in the 12 months before the claim. Nothing in these terms limits liability that cannot be limited by law, or your
          statutory rights as a consumer.
        </p>
      </Section>

      <Section n={11} title="Law">
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria. If you are a consumer living elsewhere, you also
          keep the protections of the law where you live.
        </p>
      </Section>

      <Section n={12} title="Changes to these terms">
        <p>
          If we make an important change we will tell you by email or in the app before it takes effect. Continuing to use
          DrillSim after that means you accept the new terms.
        </p>
      </Section>

      <Section n={13} title="Contact">
        <p>
          Questions about these terms? <ContactLine />.
        </p>
      </Section>
    </LegalPage>
  );
}
