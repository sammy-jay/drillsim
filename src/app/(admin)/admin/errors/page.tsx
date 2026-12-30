import type { Metadata } from "next";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { ActionForm } from "@/components/admin/ActionForm";
import { AdminTitle, Empty, FilterChips, ago, fmtDateTime, param, requestTime } from "@/components/admin/ui";
import { adminDeleteError } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin/auth";
import { listErrors } from "@/lib/admin/data";

export const instant = false;

export const metadata: Metadata = { title: "Errors" };

const RANGES = [
  { id: "1", label: "24 hours" },
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
] as const;

async function Errors({ searchParams }: { searchParams: PageProps<"/admin/errors">["searchParams"] }) {
  await requireAdmin("/admin/errors");
  const sp = await searchParams;
  const raw = param(sp.days);
  const days = raw === "1" || raw === "30" ? raw : "7";
  const now = await requestTime();
  const errors = await listErrors(Number(days));
  return (
    <>
      <AdminTitle
        title="Errors"
        description="Crashes reported by the server and by visitors' browsers. Repeats of the same error share an entry; entries go after 30 quiet days."
        actions={
          errors.length ? <ActionForm action={adminDeleteError} fields={{ all: "1" }} submit="Clear all" variant="danger" inline confirm="Clear the whole error log?" /> : null
        }
      />
      <div className="mb-4">
        <FilterChips base="/admin/errors" name="days" current={days} options={RANGES} fallback="7" />
      </div>
      {errors.length ? (
        <div className="space-y-3">
          {errors.map((e) => (
            <Panel
              key={e.id}
              title={<span className="break-all">{e.message || "(no message)"}</span>}
              subtitle={`${e.source} · ${e.kind} · ${e.path || "—"}`}
              actions={<Badge status={e.count > 10 ? "serious" : "warning"}>{e.count}×</Badge>}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-3">
                <span>
                  Last {ago(e.lastAt, now)} · first {fmtDateTime(e.firstAt)}
                  {e.digest ? ` · digest ${e.digest}` : ""}
                </span>
                <ActionForm action={adminDeleteError} fields={{ errorId: e.id }} submit="Dismiss" variant="quiet" inline />
              </div>
              {e.stack && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[12px] text-ink-3 hover:text-ink">Stack trace</summary>
                  <pre className="scroll-thin mt-2 max-h-72 overflow-auto rounded-lg bg-panel-2 p-3 text-[11.5px] leading-relaxed text-ink-2">{e.stack}</pre>
                </details>
              )}
            </Panel>
          ))}
        </div>
      ) : (
        <Empty>No errors in this period.</Empty>
      )}
    </>
  );
}

export default function ErrorsPage({ searchParams }: PageProps<"/admin/errors">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Errors searchParams={searchParams} />
    </Suspense>
  );
}
