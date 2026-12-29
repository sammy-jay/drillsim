"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, resendVerification, resetPassword } from "@/app/actions/auth";
import { FormMessage, Input, SubmitButton } from "./FormFields";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label="Email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} errors={state?.errors?.email} />
      <SubmitButton pending={pending} className="w-full">
        {state?.ok ? "Send the link again" : "Email me a reset link"}
      </SubmitButton>
      <p className="text-center text-[13px] text-ink-3">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Back to log in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={state?.errors?.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <Input label="Confirm new password" name="confirm" type="password" autoComplete="new-password" errors={state?.errors?.confirm} />
      <SubmitButton pending={pending} className="w-full">
        Set new password and log in
      </SubmitButton>
      <p className="text-center text-[12.5px] text-ink-3">Every other device signed in to your account will be signed out.</p>
    </form>
  );
}

export function ResendVerificationButton() {
  const [state, action, pending] = useActionState(resendVerification, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <SubmitButton pending={pending} variant="secondary" className="h-8 px-3 text-[12.5px]">
        Send the link again
      </SubmitButton>
      {state?.message && <span className={state.ok ? "text-[12.5px] text-ink-2" : "text-[12.5px] text-critical"}>{state.message}</span>}
    </form>
  );
}
