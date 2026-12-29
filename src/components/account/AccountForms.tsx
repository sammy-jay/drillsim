"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { changePassword, deleteAccountAction, signOutEverywhere, updateProfile } from "@/app/actions/account";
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

export function DeleteAccountForm({ blocked }: { blocked: { id: string; name: string; others: number }[] }) {
  const [state, action, pending] = useActionState(deleteAccountAction, undefined);
  if (blocked.length) {
    return (
      <div className="space-y-2 text-[13.5px] text-ink-2">
        <p>Before you can delete your account, deal with the workspaces you own that other people still use:</p>
        <ul className="space-y-1">
          {blocked.map((w) => (
            <li key={w.id}>
              <a href={`/workspace/${w.id}`} className="font-medium text-accent hover:underline">
                {w.name}
              </a>{" "}
              <span className="text-ink-3">
                ({w.others} other {w.others === 1 ? "member" : "members"})
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[12.5px] text-ink-3">Delete the workspace from its settings, or contact us to hand it over to a colleague.</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage message={state?.message} />
      <p className="text-[13px] leading-relaxed text-ink-2">
        This deletes your profile, learning progress, scores, saved reports and projects, and any workspace you own alone. Any
        subscription is cancelled straight away. It can&apos;t be undone, so download your data first if you want a copy.
      </p>
      <Input label="Your password" name="password" type="password" autoComplete="current-password" errors={state?.errors?.password} />
      <label className="flex items-start gap-2.5 text-[13px] text-ink-2">
        <input type="checkbox" name="confirm" className="mt-0.5 size-4 accent-[var(--critical)]" />
        I understand my account and data will be permanently deleted.
      </label>
      {state?.errors?.confirm && <p className="-mt-2 text-[12px] text-critical">{state.errors.confirm[0]}</p>}
      <SubmitButton pending={pending} variant="danger">
        Delete my account
      </SubmitButton>
    </form>
  );
}
