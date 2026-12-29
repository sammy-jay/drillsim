"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "@/app/actions/auth";
import { FormMessage, Input, SubmitButton } from "./FormFields";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const next = useSearchParams().get("next") ?? "";
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state?.message} />
      <Input label="Email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} errors={state?.errors?.email} />
      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state?.errors?.password}
        action={
          <Link href="/forgot-password" className="text-[12.5px] font-medium text-accent hover:underline">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton pending={pending} className="w-full">
        Log in
      </SubmitButton>
      <p className="text-center text-[13px] text-ink-3">
        New to DrillSim?{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-medium text-accent hover:underline">
          Create a free account
        </Link>
      </p>
    </form>
  );
}
