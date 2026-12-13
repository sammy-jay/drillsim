import type { Metadata } from "next";
import { Suspense } from "react";
import { RegisterForm } from "@/components/account/RegisterForm";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { countryOptions } from "@/lib/auth/countries";
import { getRequestCountry } from "@/lib/auth/geo";

export const metadata: Metadata = { title: "Create your account" };

/** Pre-selects the visitor's detected country, which decides the billing provider. */
async function RegisterWithCountry() {
  const country = await getRequestCountry();
  return <RegisterForm countries={countryOptions()} defaultCountry={country} />;
}

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">Create your free account</h1>
      <p className="mt-1.5 text-[14px] text-ink-2">Start learning in a minute. No card required.</p>
      <div className="mt-7">
        <Suspense fallback={<AuthFormSkeleton fields={4} />}>
          <RegisterWithCountry />
        </Suspense>
      </div>
    </>
  );
}
