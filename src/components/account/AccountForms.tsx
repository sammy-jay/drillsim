"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { changePassword, signOutEverywhere, updateProfile } from "@/app/actions/account";
import { FormMessage, Input, Select, SubmitButton } from "./FormFields";

export function ProfileForm({
  name,
  email,
  country,
  countries,
}: {
  name: string;
  email: string;
  country: string | null;
  countries: { code: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label="Full name" name="name" autoComplete="name" defaultValue={state?.values?.name ?? name} errors={state?.errors?.name} />
      <div>
        <div className="mb-1.5 text-[12.5px] font-medium text-ink-2">Email</div>
        <div className="flex h-10 items-center rounded-lg border border-line bg-panel-3/50 px-3 text-[14px] text-ink-2">{email}</div>
      </div>
      <Select
        label="Country"
        name="country"
        options={countries}
        defaultValue={state?.values?.country ?? country ?? ""}
        errors={state?.errors?.country}
        hint="Used for your billing currency when your location can't be detected."
      />
      <SubmitButton pending={pending}>Save profile</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4" noValidate>
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label="Current password" name="current" type="password" autoComplete="current-password" errors={state?.errors?.current} />
      <Input
        label="New password"
        name="next"
        type="password"
        autoComplete="new-password"
        errors={state?.errors?.next}
        hint="At least 8 characters, with a letter and a number."
      />
      <Input label="Confirm new password" name="confirm" type="password" autoComplete="new-password" errors={state?.errors?.confirm} />
      <SubmitButton pending={pending}>Change password</SubmitButton>
    </form>
  );
}

function PendingSubmit({ children, variant }: { children: ReactNode; variant?: "primary" | "secondary" | "danger" }) {
  const { pending } = useFormStatus();
  return (
    <SubmitButton pending={pending} variant={variant}>
      {children}
    </SubmitButton>
  );
}

export function SignOutEverywhereForm() {
  return (
    <form action={signOutEverywhere}>
      <PendingSubmit variant="danger">Sign out of all devices</PendingSubmit>
    </form>
  );
}
