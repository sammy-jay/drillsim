import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge, Callout, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { ActionForm } from "@/components/admin/ActionForm";
import { AuditList } from "@/components/admin/AuditList";
import { AdminTitle, Empty, Field, Row, ago, cellLink, dateIn, fmtDate, fmtDateTime, requestTime } from "@/components/admin/ui";
import {
  adminDeleteUser,
  adminGrantPro,
  adminRenameUser,
  adminResendVerification,
  adminRestoreCertificate,
  adminRevokeCertificate,
  adminRevokePro,
  adminSendReset,
  adminSignOutEverywhere,
  adminSuspend,
  adminUnsuspend,
  adminVerifyEmail,
} from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin/auth";
import { listAudit } from "@/lib/admin/audit";
import { getUserDetail } from "@/lib/admin/data";
import { SCENARIO_LABEL } from "@/lib/training/results";
import { ROLE_LABEL } from "@/lib/workspace/types";

export const instant = false;

export const metadata: Metadata = { title: "Account" };

const mins = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

async function Account({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/users/${id}`);
  const now = await requestTime();
  const [u, history] = await Promise.all([getUserDetail(id, new Date(now)), listAudit({ targetId: id, size: 25 })]);
  if (!u) notFound();
  const self = admin._id.toHexString() === u.id;
  const protectedAccount = self || u.admin;
  const f = { userId: u.id };
  const kd = u.training.stats.scored["kick-drill"];
  const hh = u.training.stats.scored["hazard-hunt"];

  return (
    <>
      <AdminTitle
        back={{ href: "/admin/users", label: "People" }}
        title={u.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {u.email}
            {u.plan !== "Free" ? <Badge status="good">{u.plan}</Badge> : <Badge status="info">Free</Badge>}
            {u.admin && <Badge status="info">Admin</Badge>}
            {u.suspendedAt && <Badge status="critical">Suspended</Badge>}
            {!u.verified && <Badge status="warning">Email not confirmed</Badge>}
          </span>
        }
      />
      {u.suspendedAt && (
        <Callout status="critical" title={`Suspended ${fmtDate(u.suspendedAt)}`} className="mb-5">
          {u.suspendReason || "No reason recorded."} They can&rsquo;t sign in or reset their password until restored.
        </Callout>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Panel title="Account">
            <div className="grid gap-x-8 md:grid-cols-2">
              <div>
                <Row k="Account id">
                  <code className="text-[12px]">{u.id}</code>
                </Row>
                <Row k="Country">{u.country ?? "—"}</Row>
                <Row k="Joined">{fmtDateTime(u.createdAt)}</Row>
                <Row k="Last seen">{ago(u.lastSeenAt, now)}</Row>
                <Row k="Email confirmed">{u.verifiedAt ? fmtDate(u.verifiedAt) : "No"}</Row>
              </div>
              <div>
                <Row k="Plan">{u.plan}</Row>
                {u.subscription ? (
                  <>
                    <Row k="Subscription">
                      {u.subscription.provider} · {u.subscription.interval ?? "monthly"} · {u.subscription.status}
                      {u.subscription.cancelAtPeriodEnd ? " · cancelling" : ""}
                    </Row>
                    <Row k="Period ends">{fmtDate(u.subscription.currentPeriodEnd)}</Row>
                    <Row k="Subscription id">
                      <code className="text-[11.5px]">{u.subscription.subscriptionId ?? "—"}</code>
                    </Row>
                  </>
                ) : (
                  <Row k="Subscription">None</Row>
                )}
                {u.stripeCustomerId && (
                  <Row k="Stripe customer">
                    <code className="text-[11.5px]">{u.stripeCustomerId}</code>
                  </Row>
                )}
                {u.paystackCustomerCode && (
                  <Row k="Paystack customer">
                    <code className="text-[11.5px]">{u.paystackCustomerCode}</code>
                  </Row>
                )}
                {u.proGrant && (
                  <Row k="Complimentary Pro">
                    {u.proGrant.active ? "until" : "ended"} {fmtDate(u.proGrant.until)} · {u.proGrant.reason}
                  </Row>
                )}
              </div>
            </div>
          </Panel>

          <Panel title="Learning" subtitle={`${u.learning.lessons} of ${u.learning.totalLessons} lessons · ${u.learning.examsPassed} of ${u.learning.totalCourses} exams passed · ${u.learning.days} study days${u.learning.lastDay ? ` (last ${fmtDate(u.learning.lastDay)})` : ""} · ${u.learning.cards} flashcards reviewed`}>
            {u.learning.courses.length ? (
              <DataTable
                columns={[
                  { key: "course", label: "Course" },
                  { key: "lessons", label: "Lessons", align: "right" },
                  { key: "exam", label: "Best exam", align: "right" },
                  { key: "at", label: "Exam taken" },
                ]}
                rows={u.learning.courses.map((c) => ({
                  course: (
                    <span>
                      {c.title}
                      <span className="block text-[11.5px] text-ink-3">{c.path}</span>
                    </span>
                  ),
                  lessons: `${c.lessonsDone}/${c.lessons}`,
                  exam: c.examBest === null ? "—" : `${c.examBest}%`,
                  at: fmtDate(c.examAt),
                }))}
              />
            ) : (
              <Empty>No lessons or exams yet.</Empty>
            )}
          </Panel>

          <Panel title="Scored training" subtitle={`Results shared to workspaces · ${mins(u.training.stats.practiceSeconds)} of rig walks and Field Life`}>
            <div className="mb-3 grid gap-2 text-[13px] sm:grid-cols-2">
              <Row k="Kick drill">
                {kd.attempts ? `${kd.passes}/${kd.attempts} passed · best ${kd.best}` : "—"}
              </Row>
              <Row k="Hazard hunt">
                {hh.attempts ? `${hh.passes}/${hh.attempts} passed · best ${hh.best}` : "—"}
              </Row>
            </div>
            {u.training.recent.length ? (
              <DataTable
                columns={[
                  { key: "at", label: "When" },
                  { key: "scenario", label: "Scenario" },
                  { key: "score", label: "Score", align: "right" },
                  { key: "summary", label: "Summary", className: "whitespace-normal" },
                ]}
                rows={u.training.recent.map((r) => ({
                  at: ago(r.at, now),
                  scenario: SCENARIO_LABEL[r.scenario],
                  score: r.score === null ? mins(r.seconds) : <span className={r.passed ? "text-good-ink" : "text-critical"}>{r.score}</span>,
                  summary: <span className="text-ink-2">{r.summary}</span>,
                }))}
              />
            ) : (
              <Empty>No shared results.</Empty>
            )}
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Workspaces">
              {u.workspaces.length ? (
                <ul className="divide-y divide-line">
                  {u.workspaces.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                      <Link href={`/admin/workspaces/${w.id}`} className={cellLink}>
                        {w.name}
                      </Link>
                      <span className="shrink-0 text-[12px] text-ink-3">
                        {ROLE_LABEL[w.role]} · {w.members} member{w.members === 1 ? "" : "s"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Not in any workspace.</Empty>
              )}
            </Panel>
            <Panel title="Certificates">
              {u.certificates.length ? (
                <ul className="divide-y divide-line">
                  {u.certificates.map((c) => (
                    <li key={c.code} className="space-y-1.5 py-2 text-[13px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0">
                          {c.pathTitle}
                          <span className="block text-[11.5px] text-ink-3">
                            <Link href={`/verify/${c.code}`} className="hover:text-ink hover:underline">
                              {c.code}
                            </Link>{" "}
                            · issued {fmtDate(c.issuedAt)}
                          </span>
                        </span>
                        {c.revokedAt && <Badge status="critical">Withdrawn</Badge>}
                      </div>
                      {c.revokedAt ? (
                        <ActionForm action={adminRestoreCertificate} fields={{ code: c.code }} submit="Restore" variant="quiet" inline />
                      ) : (
                        <ActionForm action={adminRevokeCertificate} fields={{ code: c.code }} submit="Withdraw" variant="danger" inline confirm="Withdraw this certificate? The public verification page will say it was withdrawn.">
                          <input name="reason" required minLength={3} placeholder="Reason (for the log)" className="h-8 min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-2 text-[12.5px] text-ink outline-none focus:border-accent" />
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>None yet.</Empty>
              )}
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Messages sent">
              {u.messages.length ? (
                <ul className="divide-y divide-line">
                  {u.messages.map((m) => (
                    <li key={m.id} className="py-2 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{m.topic}</span>
                        <span className="text-[12px] text-ink-3">
                          {fmtDate(m.createdAt)} {m.handled ? "· handled" : ""}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-[12.5px] text-ink-2">{m.message}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No contact-form messages from this address.</Empty>
              )}
            </Panel>
            <Panel title="Saved data" subtitle="What the app stores for this account">
              {u.saved.length ? (
                <ul className="divide-y divide-line">
                  {u.saved.map((d) => (
                    <li key={d.key} className="flex items-center justify-between gap-3 py-1.5 text-[12.5px]">
                      <code className="truncate text-ink-2">{d.key}</code>
                      <span className="shrink-0 text-ink-3">{ago(d.updatedAt, now)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing saved.</Empty>
              )}
            </Panel>
          </div>
        </div>

        <aside className="min-w-0 space-y-5">
          <Panel title="Access">
            <div className="space-y-3">
              {!u.verified && (
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={adminVerifyEmail} fields={f} submit="Mark email confirmed" inline />
                  <ActionForm action={adminResendVerification} fields={f} submit="Resend confirmation" variant="quiet" inline />
                </div>
              )}
              <ActionForm action={adminSendReset} fields={f} submit="Send password reset link" variant="quiet" inline />
              {!protectedAccount && (
                <ActionForm action={adminSignOutEverywhere} fields={f} submit="Sign out on every device" variant="quiet" inline confirm={`Sign ${u.name} out on every device?`} />
              )}
            </div>
          </Panel>

          <Panel title="Complimentary Pro" subtitle="Pro without payment, e.g. for a pilot, a reviewer or a goodwill gesture. It ends on its own.">
            {u.proGrant?.active && (
              <div className="mb-3 space-y-2 text-[13px] text-ink-2">
                <p>
                  Active until <b className="text-ink">{fmtDate(u.proGrant.until)}</b>, granted by {u.proGrant.by}: {u.proGrant.reason}
                </p>
                <ActionForm action={adminRevokePro} fields={f} submit="End complimentary Pro" variant="danger" inline confirm="End their complimentary Pro now?" />
              </div>
            )}
            <ActionForm action={adminGrantPro} fields={f} submit={u.proGrant?.active ? "Change end date" : "Grant Pro"}>
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <Field label="Until" name="until" type="date" min={dateIn(now, 1)} defaultValue={u.proGrant?.active ? u.proGrant.until.slice(0, 10) : dateIn(now, 30)} />
                <Field label="Reason" name="reason" placeholder="e.g. Pilot for Acme Drilling" defaultValue={u.proGrant?.active ? u.proGrant.reason : ""} />
              </div>
            </ActionForm>
          </Panel>

          <Panel title="Profile">
            <ActionForm action={adminRenameUser} fields={f} submit="Save name">
              <Field label="Name (as shown on certificates)" name="name" defaultValue={u.name} />
            </ActionForm>
          </Panel>

          {!protectedAccount ? (
            <Panel title="Suspend or delete" subtitle="For abuse, chargebacks or a deletion request made by email.">
              <div className="space-y-5">
                {u.suspendedAt ? (
                  <ActionForm action={adminUnsuspend} fields={f} submit="Restore account" variant="primary" confirm={`Restore ${u.name}'s account?`} />
                ) : (
                  <ActionForm action={adminSuspend} fields={f} submit="Suspend account" variant="danger" confirm={`Suspend ${u.name}? They'll be signed out and can't sign in until restored.`}>
                    <Field label="Reason (kept in the audit log)" name="reason" placeholder="e.g. Shared login across a whole class" />
                  </ActionForm>
                )}
                <div className="border-t border-line pt-4">
                  <ActionForm action={adminDeleteUser} fields={f} submit="Delete account and data" variant="danger" confirm={`Permanently delete ${u.email} and everything stored for them? This can't be undone.`}>
                    <p className="text-[12.5px] text-ink-2">Cancels any subscription, deletes progress, results and certificates, and removes them from workspaces. Workspaces they own alone go too.</p>
                    <Field label="Type their email to confirm" name="confirm" placeholder={u.email} />
                    <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
                      <input type="checkbox" name="notify" value="1" defaultChecked className="accent-[var(--accent)]" /> Email them that the account was deleted
                    </label>
                  </ActionForm>
                </div>
              </div>
            </Panel>
          ) : (
            <Callout status="info">{self ? "This is your own account, so suspend and delete aren't offered here." : "This is an admin account. To suspend or delete it, remove the address from ADMIN_EMAILS first."}</Callout>
          )}

          <Panel title="History" subtitle="Admin changes to this account">
            <AuditList rows={history.rows} now={now} compact />
          </Panel>
        </aside>
      </div>
    </>
  );
}

export default function AccountPage({ params }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Account params={params} />
    </Suspense>
  );
}
