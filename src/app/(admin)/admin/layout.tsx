import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminMobileBar, AdminSidebar } from "@/components/admin/AdminNav";

/*
 * Super admin area. The shell is static; every page checks requireAdmin itself (inside
 * Suspense), so a non-admin sees a 404 and nothing about the area is revealed.
 */

export const metadata: Metadata = {
  title: { template: "%s · Admin · DrillSim", default: "Admin · DrillSim" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminMobileBar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
