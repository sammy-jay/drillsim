"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signup } from "@/app/actions/auth";
import { FormMessage, Input, Select, SubmitButton } from "./FormFields";

export function RegisterForm({ countries, defaultCountry }: { countries: { code: string; name: string }[]; defaultCountry?: string | null }) {
  const [state, action, pending] = useActionState(signup, undefined);
  const next = useSearchParams().get("next") ?? "";
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state?.message} />
      <Input label="Full name" name="name" autoComplete="name" defaultValue={state?.values?.name} errors={state?.errors?.name} />
      <Input label="Email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} errors={state?.errors?.email} />
      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={state?.errors?.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <Select
        label="Country"
        name="country"
        options={countries}
        defaultValue={state?.values?.country || defaultCountry || ""}
        errors={state?.errors?.country}
        hint="Sets your billing currency: naira (Paystack) for Nigeria, US dollars (Stripe) elsewhere."
      />
      <SubmitButton pending={pending} className="w-full">
        Create account
      </SubmitButton>
      <p className="text-center text-[12px] leading-relaxed text-ink-3">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="underline hover:text-ink">
          Terms of Service
        </Link>{" "}
        and confirm you have read the{" "}
        <Link href="/privacy" className="underline hover:text-ink">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="text-center text-[13px] text-ink-3">
        Already have an account?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
