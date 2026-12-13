import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/ui/Panel";
import { PasswordForm, ProfileForm, SignOutEverywhereForm } from "@/components/account/AccountForms";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { requireUser } from "@/lib/auth/dal";
import { countryOptions } from "@/lib/auth/countries";

export const metadata: Metadata = { title: "Account" };

async function AccountPanels() {
  const user = await requireUser("/account");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Profile" subtitle="Your name appears on your learning certificates.">
        <ProfileForm name={user.name} email={user.email} country={user.country} countries={countryOptions()} />
      </Panel>
      <div className="space-y-4">
        <Panel title="Password" subtitle="Changing it signs you out on every other device.">
          <PasswordForm />
        </Panel>
        <Panel title="Plan" subtitle={user.plan === "pro" ? "You're on DrillSim Pro." : "You're on the Free plan."}>
          <Link href="/billing" className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-accent hover:underline">
            Manage plan and billing <ArrowRight size={14} />
          </Link>
        </Panel>
        <Panel title="Sessions" subtitle="Lost a device or used a shared computer? End every session, including this one.">
          <SignOutEverywhereForm />
        </Panel>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <PageContainer>
      <PageHeader eyebrow="Account" title="Your account" description="Manage your profile, password and sessions." />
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
