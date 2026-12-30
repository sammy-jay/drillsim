import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { AdminTitle, Empty, cellLink, fmtDate, requestTime } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { billing } from "@/lib/admin/data";

export const instant = false;

export const metadata: Metadata = { title: "Billing & licences" };

async function Billing() {
  await requireAdmin("/admin/billing");
  const now = await requestTime();
  const b = await billing(new Date(now));
  const person = (id: string, name: string, email: string) => (
    <Link href={`/admin/users/${id}`} className={cellLink}>
      {name}
      <span className="block text-[11.5px] font-normal text-ink-3">{email}</span>
    </Link>
  );
  return (
    <>
      <AdminTitle
        title="Billing & licences"
        description="Card subscriptions (Stripe, Paystack), complimentary Pro and invoiced team licences. Refunds and invoices themselves live in each provider's dashboard."
      />
      <div className="space-y-5">
        <Panel title="Subscriptions" subtitle={`${b.subscriptions.filter((s) => s.pro).length} giving Pro now`}>
          {b.subscriptions.length ? (
            <DataTable
              maxHeight={520}
              columns={[
                { key: "who", label: "Account" },
                { key: "provider", label: "Provider" },
                { key: "plan", label: "Billing" },
                { key: "status", label: "Status" },
                { key: "end", label: "Period ends" },
                { key: "updated", label: "Updated" },
              ]}
              rows={b.subscriptions.map((s) => ({
                who: person(s.userId, s.name, s.email),
                provider: s.provider === "stripe" ? "Stripe" : "Paystack",
                plan: s.interval ?? "monthly",
                status: s.pro ? <Badge status={s.cancelAtPeriodEnd || s.status !== "active" ? "warning" : "good"}>{s.cancelAtPeriodEnd ? "cancelling" : s.status}</Badge> : <Badge status="info">{s.status}</Badge>,
                end: fmtDate(s.currentPeriodEnd),
                updated: fmtDate(s.updatedAt),
              }))}
            />
          ) : (
            <Empty>No subscriptions yet.</Empty>
          )}
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Team licences" subtitle="Grant or change one from the workspace's page.">
            {b.licences.length ? (
              <DataTable
                columns={[
                  { key: "ws", label: "Workspace" },
                  { key: "seats", label: "Seats", align: "right" },
                  { key: "until", label: "Until" },
                  { key: "ref", label: "Reference" },
                ]}
                rows={b.licences.map((l) => ({
                  ws: (
                    <Link href={`/admin/workspaces/${l.id}`} className={cellLink}>
                      {l.name}
                    </Link>
                  ),
                  seats: (
                    <span className={l.members > l.seats ? "text-warning-ink" : undefined}>
                      {l.members}/{l.seats}
                    </span>
                  ),
                  until: l.active ? fmtDate(l.until) : <Badge status="info">Ended {fmtDate(l.until)}</Badge>,
                  ref: l.reference ?? "—",
                }))}
              />
            ) : (
              <Empty>No team licences yet.</Empty>
            )}
          </Panel>
          <Panel title="Complimentary Pro" subtitle="Grant or end it from the person's page.">
            {b.grants.length ? (
              <DataTable
                columns={[
                  { key: "who", label: "Account" },
                  { key: "until", label: "Until" },
                  { key: "reason", label: "Reason", className: "whitespace-normal" },
                ]}
                rows={b.grants.map((g) => ({
                  who: person(g.userId, g.name, g.email),
                  until: g.active ? fmtDate(g.until) : <Badge status="info">Ended {fmtDate(g.until)}</Badge>,
                  reason: (
                    <span className="text-ink-2">
                      {g.reason}
                      <span className="block text-[11.5px] text-ink-3">by {g.by}</span>
                    </span>
                  ),
                }))}
              />
            ) : (
              <Empty>None granted.</Empty>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Billing />
    </Suspense>
  );
}
