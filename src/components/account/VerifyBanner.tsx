import { MailCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/dal";
import { ResendVerificationButton } from "./RecoveryForms";

/** Asks signed-in users who haven't confirmed their address to do so. Renders nothing otherwise. */
export async function VerifyBanner() {
  const user = await getCurrentUser();
  if (!user || user.emailVerified) return null;
  return (
    <div className="border-b border-warning/30 bg-warning/10 px-5 py-2.5 print:hidden sm:px-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-ink">
          <MailCheck size={15} className="shrink-0 text-warning-ink" />
          <span>
            Confirm your email address. We sent a link to <span className="font-medium">{user.email}</span>. You&apos;ll need it
            to upgrade, set up a workspace or reset your password.
          </span>
        </p>
        <ResendVerificationButton />
      </div>
    </div>
  );
}
