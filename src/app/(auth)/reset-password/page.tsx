import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/account/RecoveryForms";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { peekEmailToken } from "@/lib/auth/emailTokens";
import { isDatabaseConfigured } from "@/lib/mongodb";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

async function ResetBody({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const token = (await searchParams).token;
  const live = typeof token === "string" && isDatabaseConfigured() ? await peekEmailToken(token, "reset").catch(() => null) : null;
  if (!live || typeof token !== "string") {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-critical/10 px-3 py-2.5 text-[13.5px] text-ink ring-1 ring-inset ring-critical/30">
          This reset link has expired or has already been used. Links work for 60 minutes and only once.
        </p>
        <Link href="/forgot-password" className="btn-3d inline-flex h-10 w-full items-center justify-center rounded-lg text-[14px] font-semibold">
          Send me a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-1.5 text-[14px] text-ink-2">Pick something you don&apos;t use anywhere else.</p>
      <div className="mt-7">
        <Suspense fallback={<AuthFormSkeleton fields={2} />}>
          <ResetBody searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
