import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge, Callout, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { ActionForm } from "@/components/admin/ActionForm";
import { AuditList } from "@/components/admin/AuditList";
import { AdminTitle, Empty, Field, Row, ago, cellLink, dateIn, fmtDate, requestTime } from "@/components/admin/ui";
import { adminDeleteWorkspace, adminEndLicence, adminGrantLicence, adminRemoveMember, adminRenameWorkspace, adminSetMemberRole } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin/auth";
import { listAudit } from "@/lib/admin/audit";
import { getWorkspaceDetail } from "@/lib/admin/data";
import { ROLE_LABEL } from "@/lib/workspace/types";

export const instant = false;

export const metadata: Metadata = { title: "Workspace" };

const ROLES = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
  { value: "owner", label: "Owner (hand over)" },
];

async function WorkspaceAdmin({ params }: { params: PageProps<"/admin/workspaces/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/workspaces/${id}`);
  const now = await requestTime();
  const [w, history] = await Promise.all([getWorkspaceDetail(id, new Date(now)), listAudit({ targetId: id, size: 25 })]);
  if (!w) notFound();
  const f = { workspaceId: w.id };
  const lic = w.licence;
  const over = lic?.active && w.members.length > lic.seats;

  return (
    <>
      <AdminTitle
        back={{ href: "/admin/workspaces", label: "Workspaces" }}
        title={w.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {w.members.length} member{w.members.length === 1 ? "" : "s"} · created {fmtDate(w.createdAt)}
            {lic?.active ? <Badge status="good">Team licence</Badge> : <Badge status="info">No licence</Badge>}
          </span>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Panel title="Members" subtitle={lic?.active ? `Seats go to the first ${lic.seats} to join.` : "Without a licence, members use their own plan."}>
            {over && (
              <Callout status="warning" className="mb-3">
                {w.members.length - lic!.seats} member{w.members.length - lic!.seats === 1 ? " has" : "s have"} no seat. Add seats or remove members.
              </Callout>
            )}
            <DataTable
              columns={[
                { key: "name", label: "Name" },
                { key: "role", label: "Role" },
                { key: "seat", label: "Seat" },
                { key: "joined", label: "Joined" },
                { key: "seen", label: "Last seen" },
                { key: "actions", label: "Change", className: "w-0" },
              ]}
              rows={w.members.map((m) => ({
                name: (
                  <span>
                    <Link href={`/admin/users/${m.userId}`} className={cellLink}>
                      {m.name}
                    </Link>
                    {m.suspended && <Badge status="critical" className="ml-1.5">Suspended</Badge>}
                    <span className="block text-[11.5px] text-ink-3">{m.email}</span>
                  </span>
                ),
                role: ROLE_LABEL[m.role],
                seat: lic?.active ? (m.seat ? <span className="text-good-ink">Yes</span> : <span className="text-warning-ink">No seat</span>) : "—",
                joined: fmtDate(m.joinedAt),
                seen: ago(m.lastSeenAt, now),
                actions:
                  m.role === "owner" ? (
                    <span className="text-[12px] text-ink-3">Hand over by making someone else owner</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <ActionForm action={adminSetMemberRole} fields={{ ...f, userId: m.userId }} submit="Set" variant="quiet" inline>
                        <select name="role" defaultValue={m.role} aria-label={`Role for ${m.name}`} className="h-8 rounded-md border border-line bg-panel-2 px-2 text-[12.5px] text-ink">
                          {ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </ActionForm>
                      <ActionForm action={adminRemoveMember} fields={{ ...f, userId: m.userId }} submit="Remove" variant="danger" inline confirm={`Remove ${m.name} from ${w.name}?`} />
                    </span>
                  ),
              }))}
            />
            <p className="mt-2 text-[12px] text-ink-3">{w.invites ? `${w.invites} invite link${w.invites === 1 ? "" : "s"} open.` : "No open invite links."}</p>
          </Panel>

          <Panel title="Training" subtitle={`${w.attempts} results shared to this workspace`}>
            {w.trainees.some((t) => t.lastAt) ? (
              <DataTable
                columns={[
                  { key: "name", label: "Trainee" },
                  { key: "kd", label: "Kick drill", align: "right" },
                  { key: "hh", label: "Hazard hunt", align: "right" },
                  { key: "last", label: "Last activity" },
                ]}
                rows={w.trainees.map((t) => {
                  const cell = (s: (typeof t.scored)["kick-drill"]) => (s.attempts ? `${s.passes}/${s.attempts} · best ${s.best}` : "—");
                  return { name: t.name, kd: cell(t.scored["kick-drill"]), hh: cell(t.scored["hazard-hunt"]), last: ago(t.lastAt, now) };
                })}
              />
            ) : (
              <Empty>No training results yet.</Empty>
            )}
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Shared wells">
              {w.wells.length ? (
                <ul className="divide-y divide-line">
                  {w.wells.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
                      <span className="min-w-0 truncate">{x.name}</span>
                      <span className="shrink-0 text-[12px] text-ink-3">
                        {x.status} · {ago(x.updatedAt, now)} by {x.updatedByName}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No shared wells.</Empty>
              )}
            </Panel>
            <Panel title="Activity">
              {w.activity.length ? (
                <ul className="divide-y divide-line">
                  {w.activity.map((a, i) => (
                    <li key={i} className="py-1.5 text-[12.5px]">
                      <span className="font-medium text-ink">{a.userName}</span> <span className="text-ink-2">{a.text}</span>
                      <span className="block text-[11.5px] text-ink-3">{ago(a.at, now)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No activity yet.</Empty>
              )}
            </Panel>
          </div>
        </div>

        <aside className="min-w-0 space-y-5">
          <Panel title="Team licence" subtitle="Pro for members, billed on an invoice. Record the invoice or PO number as the reference.">
            {lic && (
              <div className="mb-4">
                <Row k="Status">{lic.active ? <Badge status="good">Active</Badge> : <Badge status="info">Ended</Badge>}</Row>
                <Row k="Seats used">
                  {lic.used} of {lic.seats}
                </Row>
                <Row k="Until">{fmtDate(lic.until)}</Row>
                <Row k="Reference">{lic.reference ?? "—"}</Row>
                <Row k="Granted">{fmtDate(lic.grantedAt)}</Row>
              </div>
            )}
            <ActionForm action={adminGrantLicence} fields={f} submit={lic ? "Update licence" : "Grant licence"} variant="primary">
              <div className="grid grid-cols-[90px_1fr] gap-2">
                <Field label="Seats" name="seats" type="number" min="1" max="1000" defaultValue={String(lic?.seats ?? Math.max(5, w.members.length))} />
                <Field label="Until" name="until" type="date" min={dateIn(now, 1)} defaultValue={lic?.active ? lic.until.slice(0, 10) : dateIn(now, 365)} />
              </div>
              <Field label="Reference (invoice / PO)" name="reference" required={false} defaultValue={lic?.reference ?? ""} placeholder="e.g. INV-2027-014" />
            </ActionForm>
            {lic && (
              <div className="mt-4 border-t border-line pt-4">
                <ActionForm action={adminEndLicence} fields={f} submit="End licence now" variant="danger" confirm={`End the team licence for ${w.name}? Members lose Pro unless they pay themselves.`}>
                  <Field label="Reason (optional)" name="reason" required={false} placeholder="e.g. Contract not renewed" />
                </ActionForm>
              </div>
            )}
          </Panel>

          <Panel title="Rename">
            <ActionForm action={adminRenameWorkspace} fields={f} submit="Save name">
              <Field label="Workspace name" name="name" defaultValue={w.name} />
            </ActionForm>
          </Panel>

          <Panel title="Delete workspace" subtitle="Removes the workspace, its shared wells, results, invites and activity. Members keep their own accounts.">
            <ActionForm action={adminDeleteWorkspace} fields={f} submit="Delete workspace" variant="danger" confirm={`Permanently delete ${w.name}? This can't be undone.`}>
              <Field label="Type the workspace name to confirm" name="confirm" placeholder={w.name} />
            </ActionForm>
          </Panel>

          <Panel title="History" subtitle="Admin changes to this workspace">
            <AuditList rows={history.rows} now={now} compact />
          </Panel>
        </aside>
      </div>
    </>
  );
}

export default function WorkspaceAdminPage({ params }: PageProps<"/admin/workspaces/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <WorkspaceAdmin params={params} />
    </Suspense>
  );
}
