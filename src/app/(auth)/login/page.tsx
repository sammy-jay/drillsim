import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/account/LoginForm";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1.5 text-[14px] text-ink-2">Log in to pick up where you left off.</p>
      <div className="mt-7">
        <Suspense fallback={<AuthFormSkeleton fields={2} />}>
          <LoginForm />
        </Suspense>
      </div>
    </>
  );
}
