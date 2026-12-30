import Link from "next/link";
import { Building2, CreditCard, LogOut, ShieldCheck } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { getCurrentUser, getCurrentUserDoc } from "@/lib/auth/dal";
import { isAdmin } from "@/lib/admin/auth";

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function AccountMenuSkeleton() {
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" aria-hidden>
      <span className="size-8 shrink-0 animate-pulse rounded-full bg-panel-3" />
      <span className="flex-1 space-y-1.5">
        <span className="block h-2.5 w-24 animate-pulse rounded bg-panel-3" />
        <span className="block h-2 w-32 animate-pulse rounded bg-panel-3" />
      </span>
    </div>
  );
}

const iconLink =
  "grid size-8 shrink-0 place-items-center rounded-md text-ink-3 transition hover:bg-panel-2 hover:text-ink";

export async function AccountMenu() {
  const user = await getCurrentUser();
  if (!user) return <AccountMenuSkeleton />;
  const doc = await getCurrentUserDoc();
  const admin = doc ? isAdmin(doc) : false;
  return (
    <div className="flex items-center gap-1.5">
      <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 py-1.5 transition hover:bg-panel-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent ring-1 ring-inset ring-accent-line">
          {initialsOf(user.name)}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium text-ink">{user.name}</span>
            {user.plan === "pro" && (
              <span className="rounded bg-accent px-1 py-px text-[9.5px] font-bold uppercase tracking-wide text-accent-ink">Pro</span>
            )}
          </span>
          <span className="block truncate text-[11.5px] text-ink-3">{user.email}</span>
        </span>
      </Link>
      {admin && (
        <Link href="/admin" className={iconLink} aria-label="Admin dashboard" title="Admin dashboard">
          <ShieldCheck size={15} />
        </Link>
      )}
      <Link href="/workspace" className={iconLink} aria-label="Company workspaces" title="Company workspaces">
        <Building2 size={15} />
      </Link>
      <Link href="/billing" className={iconLink} aria-label="Plan and billing" title="Plan and billing">
        <CreditCard size={15} />
      </Link>
      <form action={logout}>
        <button type="submit" className={iconLink} aria-label="Sign out" title="Sign out">
          <LogOut size={15} />
        </button>
      </form>
    </div>
  );
}
