import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge, Callout, Stat, StatGrid } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { DailyBars } from "@/components/admin/DailyBars";
import { AdminTitle, Empty, ago, cellLink, num, pct, requestTime } from "@/components/admin/ui";
import { requireAdmin, adminEmails } from "@/lib/admin/auth";
import { overview } from "@/lib/admin/data";
import { formatPrice } from "@/lib/billing/plans";
import { emailVerificationRequired } from "@/lib/auth/users";

export const instant = false;

export const metadata: Metadata = { title: "Overview" };

async function Overview() {
  const admin = await requireAdmin("/admin");
  const now = await requestTime();
  const o = await overview(new Date(now));
  const signups30 = o.signups.reduce((a, d) => a + d.n, 0);
  const attempts30 = o.attempts.reduce((a, d) => a + d.n, 0);
  return (
    <>
      <AdminTitle title="Overview" description={`Signed in as ${admin.email}. ${adminEmails().size} admin address${adminEmails().size === 1 ? "" : "es"} configured.`} />

      <div className="space-y-5">
        {!emailVerificationRequired() && (
          <Callout status="serious" title="Email verification is off">
            EMAIL_VERIFICATION=off treats every account as confirmed, so anyone can register an address they don&rsquo;t own. Remove the setting and restart once email delivery works.
          </Callout>
        )}
        <StatGrid className="xl:grid-cols-6">
          <Stat label="Accounts" value={num(o.users)} sub={`${num(o.verified)} confirmed email`} emphasis />
          <Stat label="New this week" value={num(o.new7)} sub={`${num(o.new30)} in 30 days`} />
          <Stat label="Active this week" value={num(o.active7)} sub={`${num(o.active30)} in 30 days`} />
          <Stat label="Paying Pro" value={num(o.paying)} sub={`${o.byProvider.stripe} Stripe · ${o.byProvider.paystack} Paystack`} />
          <Stat label="Monthly revenue" value={formatPrice(o.mrr.USD, "USD")} sub={`+ ${formatPrice(o.mrr.NGN, "NGN")}`} />
          <Stat label="Team licences" value={num(o.licences)} sub={`${num(o.licensedSeats)} seats`} />
          <Stat label="Workspaces" value={num(o.workspaces)} />
          <Stat label="Complimentary Pro" value={num(o.grants)} />
          <Stat label="Cancelling" value={num(o.cancelling)} sub="Pro until period end" status={o.cancelling ? "warning" : undefined} />
          <Stat label="Certificates" value={num(o.certificates)} />
          <Stat label="Drills this week" value={num(o.attempts7)} sub={`${pct(o.passRate7)} passed`} />
          <Stat label="Suspended" value={num(o.suspended)} status={o.suspended ? "serious" : undefined} />
        </StatGrid>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Sign-ups per day" subtitle={`${num(signups30)} in the last 30 days (UTC)`}>
            <DailyBars data={o.signups} noun={["sign-up", "sign-ups"]} />
          </Panel>
          <Panel title="Scored drills per day" subtitle={`${num(attempts30)} attempts in workspaces in the last 30 days (UTC)`}>
            <DailyBars data={o.attempts} noun={["attempt", "attempts"]} />
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Newest accounts" actions={<Link href="/admin/users" className={cellLink + " text-[12.5px]"}>Everyone →</Link>}>
            {o.recentUsers.length ? (
              <ul className="divide-y divide-line">
                {o.recentUsers.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                    <span className="min-w-0">
                      <Link href={`/admin/users/${u.id}`} className={cellLink}>
                        {u.name}
                      </Link>
                      <span className="block truncate text-[12px] text-ink-3">
                        {u.email}
                        {u.country ? ` · ${u.country}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[12px] text-ink-3">
                      {!u.verified && <Badge status="warning">Unconfirmed</Badge>}
                      {ago(u.createdAt, now)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No accounts yet.</Empty>
            )}
          </Panel>

          <div className="space-y-5">
            <Panel title="Open messages" subtitle={`${num(o.openMessages)} waiting`} actions={<Link href="/admin/messages" className={cellLink + " text-[12.5px]"}>Inbox →</Link>}>
              {o.recentMessages.length ? (
                <ul className="divide-y divide-line">
                  {o.recentMessages.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                      <span className="min-w-0">
                        <span className="font-medium text-ink">{m.topic}</span>
                        <span className="block truncate text-[12px] text-ink-3">
                          {m.name} · {m.email}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] text-ink-3">{ago(m.createdAt, now)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Inbox zero.</Empty>
              )}
            </Panel>
            <Panel title="Health">
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-ink-2">
                {o.errors24 ? <Badge status="serious">{o.errors24} error{o.errors24 === 1 ? "" : "s"} in 24 h</Badge> : <Badge status="good">No errors in 24 h</Badge>}
                <Link href="/admin/errors" className={cellLink + " text-[12.5px]"}>
                  Error log →
                </Link>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

export default function AdminHome() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Overview />
    </Suspense>
  );
}
