import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/dal";

export async function WelcomeStrip() {
  const user = await getCurrentUser();
  if (!user) return null;
  const first = user.name.split(/\s+/)[0];
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel surface-3d px-5 py-3.5">
      <p className="text-[14px] text-ink-2">
        <span className="font-semibold text-ink">
          Welcome back, {first}.
        </span>{" "}
        Your progress is saved to your account on every device.
      </p>
      {user.plan === "pro" ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[12px] font-semibold text-accent ring-1 ring-inset ring-accent-line">
          <Sparkles size={13} /> DrillSim Pro
        </span>
      ) : (
        <Link href="/billing" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
          See Pro plans <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}

export function WelcomeStripSkeleton() {
  return <div className="mb-5 h-[52px] animate-pulse rounded-xl border border-line bg-panel surface-3d" aria-hidden />;
}
