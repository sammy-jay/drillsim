import { Suspense, type ReactNode } from "react";
import { MobileBar, Sidebar } from "@/components/shell/Sidebar";
import { SplashScreen } from "@/components/shell/SplashScreen";
import { AccountMenu, AccountMenuSkeleton } from "@/components/account/AccountMenu";
import { SyncBridge } from "@/components/account/SyncBridge";
import { VerifyBanner } from "@/components/account/VerifyBanner";
import { Backdrop } from "@/components/ui/Backdrop";

/*
 * Signed-in app shell. The proxy has already sent visitors without a session to /login;
 * SyncBridge re-checks the session against the database (redirecting stale sessions) and
 * starts saving progress to the account. Both read cookies, so they stream in Suspense
 * while the shell and page stay prerendered.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const account = (
    <Suspense fallback={<AccountMenuSkeleton />}>
      <AccountMenu />
    </Suspense>
  );
  return (
    <>
      <SplashScreen />
      <Backdrop />
      <div className="flex min-h-dvh">
        <Sidebar account={account} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar account={account} />
          <Suspense fallback={null}>
            <VerifyBanner />
          </Suspense>
          <main className="flex-1">{children}</main>
          <footer className="border-t border-line px-5 py-5 print:hidden text-[12px] text-ink-3 sm:px-8">
            DrillSim is an educational engineering tool. Results use simplified industry models and representative
            data; verify against company standards before operational use.
          </footer>
        </div>
      </div>
      <Suspense fallback={null}>
        <SyncBridge />
      </Suspense>
    </>
  );
}
