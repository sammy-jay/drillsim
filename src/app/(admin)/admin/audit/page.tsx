import type { Metadata } from "next";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { AdminLoading } from "@/components/admin/Loading";
import { AuditList } from "@/components/admin/AuditList";
import { AdminTitle, Pager, pageParam, requestTime } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { listAudit } from "@/lib/admin/audit";

export const instant = false;

export const metadata: Metadata = { title: "Audit log" };

async function Audit({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireAdmin("/admin/audit");
  const sp = await searchParams;
  const now = await requestTime();
  const log = await listAudit({ page: pageParam(sp.page), size: 50 });
  return (
    <>
      <AdminTitle title="Audit log" description="Every change made from this dashboard, by whom and when. Kept for two years." />
      <Panel>
        <AuditList rows={log.rows} now={now} />
      </Panel>
      <Pager base="/admin/audit" page={log.page} pages={log.pages} total={log.total} />
    </>
  );
}

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Audit searchParams={searchParams} />
    </Suspense>
  );
}
