import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Download } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/ui/Panel";
import { DeleteAccountForm, PasswordForm, ProfileForm, SignOutEverywhereForm } from "@/components/account/AccountForms";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { requireUser, requireUserDoc } from "@/lib/auth/dal";
import { sharedOwnedWorkspaces } from "@/lib/auth/accountData";
import { countryOptions } from "@/lib/auth/countries";

export const metadata: Metadata = { title: "Account" };

async function AccountPanels() {
  const [user, doc] = await Promise.all([requireUser("/account"), requireUserDoc("/account")]);
  const blocked = await sharedOwnedWorkspaces(doc);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Profile" subtitle="Your name appears on your learning certificates.">
        <ProfileForm name={user.name} email={user.email} country={user.country} countries={countryOptions()} />
      </Panel>
      <div className="space-y-4">
        <Panel title="Password" subtitle="Changing it signs you out on every other device.">
          <PasswordForm />
        </Panel>
        <Panel
          title="Plan"
          subtitle={user.team ? `You have Pro through the team licence of ${user.team.name}.` : user.plan === "pro" ? "You're on DrillSim Pro." : "You're on the Free plan."}
        >
          <Link href="/billing" className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-accent hover:underline">
            Manage plan and billing <ArrowRight size={14} />
          </Link>
        </Panel>
        <Panel title="Sessions" subtitle="Lost a device or used a shared computer? End every session, including this one.">
          <SignOutEverywhereForm />
        </Panel>
      </div>
      <Panel title="Your data" subtitle="A copy of everything DrillSim holds about you, as a JSON file.">
        <p className="text-[13px] leading-relaxed text-ink-2">
          Includes your profile, learning progress, quiz and exam scores, saved reports, engineering inputs, field projects,
          workspace memberships and training results.{" "}
          <Link href="/privacy" className="text-accent hover:underline">
            How we use your data
          </Link>
        </p>
        <a
          href="/api/account/export"
          download
          className="btn-glass mt-4 inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[14px] font-semibold"
        >
          <Download size={15} /> Download my data
        </a>
      </Panel>
      <Panel title="Delete account" subtitle="Permanently remove your account and its data.">
        <DeleteAccountForm blocked={blocked} />
      </Panel>
    </div>
  );
}

export default function AccountPage() {
  return (
    <PageContainer>
      <PageHeader eyebrow="Account" title="Your account" description="Manage your profile, password, sessions and data." />
      <Suspense
        fallback={
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Profile">
              <AuthFormSkeleton fields={3} />
            </Panel>
            <Panel title="Password">
              <AuthFormSkeleton fields={3} />
            </Panel>
          </div>
        }
      >
        <AccountPanels />
      </Suspense>
    </PageContainer>
  );
}
