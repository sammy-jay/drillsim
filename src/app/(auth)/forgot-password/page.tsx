import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/account/RecoveryForms";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">Forgot your password?</h1>
      <p className="mt-1.5 text-[14px] text-ink-2">Enter the email you signed up with and we&apos;ll send you a link to choose a new one.</p>
      <div className="mt-7">
        <ForgotPasswordForm />
      </div>
    </>
  );
}
