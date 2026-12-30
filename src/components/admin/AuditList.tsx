import Link from "next/link";
import type { AuditView } from "@/lib/admin/audit";
import { Empty, ago, cellLink, fmtDateTime } from "./ui";

const targetHref = (r: AuditView) =>
  r.targetType === "user" ? `/admin/users/${r.targetId}` : r.targetType === "workspace" ? `/admin/workspaces/${r.targetId}` : r.targetType === "certificate" ? `/verify/${r.targetId}` : null;

/** Admin changes, newest first. `compact` drops the target column for a single record's history. */
export function AuditList({ rows, now, compact = false }: { rows: AuditView[]; now: number; compact?: boolean }) {
  if (!rows.length) return <Empty>No admin changes yet.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => {
        const href = targetHref(r);
        return (
          <li key={r.id} className="py-2 text-[13px]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium text-ink">{r.action}</span>
              <span className="text-[11.5px] text-ink-3" title={fmtDateTime(r.at)}>
                {ago(r.at, now)}
              </span>
            </div>
            {!compact && (
              <div className="text-[12.5px]">
                {href ? (
                  <Link href={href} className={cellLink}>
                    {r.targetLabel}
                  </Link>
                ) : (
                  <span className="text-ink-2">{r.targetLabel}</span>
                )}
              </div>
            )}
            {r.details && <p className="text-[12.5px] text-ink-2">{r.details}</p>}
            <p className="text-[11.5px] text-ink-3">by {r.adminEmail}</p>
          </li>
        );
      })}
    </ul>
  );
}
