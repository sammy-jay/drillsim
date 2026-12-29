import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

const RESULT = {
  ok: { good: true, title: "Email confirmed", body: "Thanks. Your address is confirmed, so you can reset your password, upgrade and set up a company workspace." },
  expired: { good: false, title: "This link has expired", body: "Confirmation links work for 48 hours and only once. Log in and use “Send the link again” at the top of the page for a new one." },
  error: { good: false, title: "We couldn't confirm your email", body: "Something went wrong on our side. Please try the link again in a minute." },
} as const;

async function Result({ searchParams }: { searchParams: PageProps<"/verify-email">["searchParams"] }) {
  const s = (await searchParams).status;
  const r = RESULT[s === "ok" || s === "expired" ? s : "error"];
  const Icon = r.good ? CheckCircle2 : CircleAlert;
  return (
    <>
      <Icon size={34} className={r.good ? "text-good" : "text-warning"} />
      <h1 className="mt-4 text-[26px] font-semibold tracking-tight text-ink">{r.title}</h1>
      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{r.body}</p>
      <Link href="/dashboard" className="btn-3d mt-7 inline-flex h-10 w-full items-center justify-center rounded-lg text-[14px] font-semibold">
        Go to my dashboard
      </Link>
    </>
  );
}

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <Suspense fallback={<div className="h-40" />}>
      <Result searchParams={searchParams} />
    </Suspense>
  );
}
