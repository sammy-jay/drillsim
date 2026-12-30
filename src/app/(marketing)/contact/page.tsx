import type { Metadata } from "next";
import { Suspense } from "react";
import { Building2, FileText, Mail, Users } from "lucide-react";
import { ContactForm } from "@/components/marketing/ContactForm";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { getCurrentUser } from "@/lib/auth/dal";
import { COMPANY } from "@/lib/site/company";
import { TEAM_BANDS, formatPrice } from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Team licences for companies, colleges and training providers, account help, billing and privacy requests.",
};

const TEAM = [
  { icon: Users, title: "Pro for every seat", body: "Every member of your workspace gets the full curriculum, exams and certificates." },
  { icon: FileText, title: "One invoice", body: "Pay by bank transfer or against a purchase order. No cards needed." },
  { icon: Building2, title: "Instructor view included", body: "See every trainee's kick-drill and hazard-hunt scores in one place." },
];

/** Pre-fills the form for signed-in users. */
async function FormWithUser() {
  const user = await getCurrentUser().catch(() => null);
  return <ContactForm name={user?.name} email={user?.email} />;
}

export default function ContactPage() {
  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[1.2fr_0.8fr]">
      <div>
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Contact</div>
        <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-ink sm:text-[40px]">Talk to us</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2">
          Training a team, a class or a graduate intake? Need help with your account or a payment? Send us a message and we&apos;ll
          get back to you, usually within one working day.
        </p>
        <div className="surface-3d mt-8 rounded-2xl border border-line p-6">
          <Suspense fallback={<AuthFormSkeleton fields={4} />}>
            <FormWithUser />
          </Suspense>
        </div>
      </div>

      <aside className="space-y-4 lg:pt-24">
        <div className="surface-3d rounded-2xl border border-line p-6">
          <h2 className="text-[16px] font-semibold text-ink">Team licences</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
            For companies, colleges and training providers. Tell us how many people and we&apos;ll send a quote.
          </p>
          <ul className="mt-4 space-y-3">
            {TEAM.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <Icon size={17} className="mt-0.5 shrink-0 text-accent" />
                <div>
                  <div className="text-[13.5px] font-semibold text-ink">{title}</div>
                  <p className="text-[13px] leading-relaxed text-ink-2">{body}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-4">
            <div className="text-[12px] font-medium text-ink-3">List price per seat, per year</div>
            <ul className="mt-2 space-y-1 text-[13px]">
              {TEAM_BANDS.map((b) => (
                <li key={b.from} className="flex justify-between">
                  <span className="text-ink-2">{b.to ? `${b.from}–${b.to} seats` : `${b.from}+ seats`}</span>
                  <span className="num font-semibold text-ink">
                    {formatPrice(b.perSeat.USD, "USD")} · {formatPrice(b.perSeat.NGN, "NGN")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {COMPANY.email && (
          <div className="surface-3d rounded-2xl border border-line p-6">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <Mail size={16} className="text-accent" /> Email
            </h2>
            <a href={`mailto:${COMPANY.email}`} className="mt-1 block text-[14px] text-accent hover:underline">
              {COMPANY.email}
            </a>
          </div>
        )}
      </aside>
    </div>
  );
}
