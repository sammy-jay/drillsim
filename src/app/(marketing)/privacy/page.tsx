import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List, Section, who } from "@/components/marketing/Legal";
import { COMPANY } from "@/lib/site/company";

export const metadata: Metadata = { title: "Privacy Policy", description: "What personal data DrillSim collects, why, who we share it with and your rights." };

/* Draft wording: have it reviewed by a lawyer before relying on it. */
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <p>
          This policy explains what personal data {who()} collects when you use DrillSim, why, who we share it with and the
          rights you have. We are the data controller{COMPANY.address ? ` (${COMPANY.address})` : ""}. We follow the Nigeria Data
          Protection Act 2023 and, for people in the European Economic Area and the United Kingdom, the GDPR.
        </p>
      }
    >
      <Section n={1} title="What we collect">
        <List
          items={[
            <><strong className="text-ink">Account details:</strong> your name, email address, country and a securely hashed password (we never store the password itself).</>,
            <><strong className="text-ink">Learning and practice data:</strong> lessons completed, quiz and exam scores, flashcards, certificates, rig-training scores, daily reports, engineering tool inputs and Field Life projects.</>,
            <><strong className="text-ink">Workspace data:</strong> the workspaces you belong to, your role, wells and files you add, and a log of changes you make.</>,
            <><strong className="text-ink">Billing details:</strong> your plan, subscription status and the customer reference from Stripe or Paystack. Card and bank details go straight to them; we never see them.</>,
            <><strong className="text-ink">Messages:</strong> what you send us through the contact form.</>,
            <><strong className="text-ink">Technical data:</strong> your IP address and the country it suggests, used briefly to choose your billing currency and to stop abuse. IP addresses are stored only as one-way hashes, for at most 24 hours.</>,
          ]}
        />
      </Section>

      <Section n={2} title="Why we use it">
        <List
          items={[
            "To run your account and keep your progress in sync across devices (to perform our contract with you).",
            "To take payments, send receipts and keep financial records (contract and legal obligation).",
            "To show workspace owners and admins their members' training results (contract with your organisation; you are told when you join).",
            "To send emails you need: confirming your address, password resets, security alerts and replies to your messages. We do not send marketing email without your consent.",
            "To keep DrillSim secure and prevent fraud and abuse (legitimate interest).",
          ]}
        />
      </Section>

      <Section n={3} title="Who we share it with">
        <p>We do not sell your data. We share it only with the services that run DrillSim for us, under contracts that protect it:</p>
        <List
          items={[
            "our hosting provider and database host, which store and serve the app and your data;",
            "Resend, which delivers our emails;",
            "Stripe and Paystack, which take payments;",
            "the owners and admins of a workspace you join, who see your name, email address and training results;",
            "anyone you give a certificate ID to: the public check page shows the name, learning path and completion date for that ID.",
          ]}
        />
        <p>We may also disclose data where the law requires it.</p>
      </Section>

      <Section n={4} title="International transfers">
        <p>
          Some of these providers process data outside Nigeria and the EEA. Where they do, we rely on safeguards the law accepts,
          such as standard contractual clauses or an adequacy decision.
        </p>
      </Section>

      <Section n={5} title="How long we keep it">
        <List
          items={[
            "Account, learning and practice data: until you delete your account.",
            "Workspace activity logs: 12 months.",
            "Contact-form messages: 2 years.",
            "Payment records: held by Stripe or Paystack for as long as financial law requires.",
          ]}
        />
        <p>When you delete your account we delete your data straight away. Copies in database backups are removed as those backups expire.</p>
      </Section>

      <Section n={6} title="Cookies and local storage">
        <p>
          We use one cookie, which keeps you signed in. Your browser also stores your theme and recent progress so pages load
          quickly. We use no advertising or tracking cookies, so there is nothing to opt out of.
        </p>
      </Section>

      <Section n={7} title="Your rights">
        <p>You can:</p>
        <List
          items={[
            <>see and download your data: use <strong className="text-ink">Download my data</strong> on the <Link href="/account" className="text-accent hover:underline">Account page</Link>;</>,
            "correct your name and country on the Account page, or ask us to correct anything else;",
            <>delete your account and its data: use <strong className="text-ink">Delete account</strong> on the Account page;</>,
            "object to or ask us to restrict some uses, and withdraw any consent you have given;",
            "complain to the Nigeria Data Protection Commission, or the data protection authority where you live.",
          ]}
        />
        <p>
          For anything else, <ContactLine topic="privacy" />. We reply within 30 days.
        </p>
      </Section>

      <Section n={8} title="Security">
        <p>
          Passwords are hashed, connections are encrypted, sessions can be ended from every device at once, and repeated sign-in
          attempts are blocked. No system is perfect: if a breach affects your data we will tell you and the regulator as the law
          requires.
        </p>
      </Section>

      <Section n={9} title="Children">
        <p>DrillSim is for people aged 16 and over. If you believe a younger child has an account, contact us and we will delete it.</p>
      </Section>

      <Section n={10} title="Changes">
        <p>We will update the date above when this policy changes, and email you before any important change.</p>
      </Section>
    </LegalPage>
  );
}
