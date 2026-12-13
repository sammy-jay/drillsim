import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { hasSession } from "@/lib/auth/dal";

export const ctaPrimary =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-accent-ink transition hover:brightness-110";
export const ctaSecondary =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium text-ink-2 transition hover:bg-panel-2 hover:text-ink";

/** Header buttons: "Log in / Get started" for visitors, "Open dashboard" for members. */
export async function HeaderAuth() {
  if (await hasSession()) {
    return (
      <Link href="/dashboard" className={ctaPrimary}>
        Open dashboard <ArrowRight size={14} />
      </Link>
    );
  }
  return <HeaderAuthGuest />;
}

export function HeaderAuthGuest() {
  return (
    <>
      <Link href="/login" className={ctaSecondary}>
        Log in
      </Link>
      <Link href="/register" className={ctaPrimary}>
        Get started
      </Link>
    </>
  );
}
