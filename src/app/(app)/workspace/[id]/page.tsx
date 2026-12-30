import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ChartSpline, FileUp, ScrollText, Sparkles } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Stat";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { TrainingPanel } from "@/components/workspace/TrainingPanel";
import { DeleteWell, DeleteWorkspaceForm, InviteForm, MemberControls, RenameForm, RevokeInvite, WellStatusSelect } from "@/components/workspace/WorkspaceForms";
import { requireUserDoc } from "@/lib/auth/dal";
import { getWorkspace, listActivity, listInvites, listMembers, listResults, listWells } from "@/lib/workspace/server";
import { ROLE_LABEL, canManage } from "@/lib/workspace/types";
import { licenceStatus } from "@/lib/workspace/licence";
import { toObjectId } from "@/lib/auth/users";

/**
 * Private, per-user page behind an id nobody can list in advance, so there is no shared
 * shell to prerender: the app shell's current-path hooks render with the request instead.
 */
export const instant = false;

export const metadata: Metadata = { title: "Workspace" };

/** The request time, for "2 h ago" labels (a Server Component renders once per request). */
const requestTime = async () => Date.now();

const fmtFt = (v: number | null) => (v === null ? "—" : `${Math.round(v).toLocaleString("en-US")} ft`);

function ago(iso: string, now: number) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

async function Workspace({ params }: { params: PageProps<"/workspace/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireUserDoc(`/workspace/${id}`);
  const ws = await getWorkspace(user, id);
  if (!ws) notFound();
  const manage = canManage(ws.role);
  const [wells, members, activity, invites, training] = await Promise.all([
    listWells(user, id),
    listMembers(user, id),
    listActivity(user, id),
    manage ? listInvites(user, id) : Promise.resolve([]),
    listResults(user, id),
  ]);
  const seats = manage ? await licenceStatus(toObjectId(id)!) : null;
  const now = await requestTime();

  // Activity grouped by day, newest first.
  const days: { day: string; items: typeof activity }[] = [];
  for (const a of activity) {
    const d = dayLabel(a.at);
    if (days[days.length - 1]?.day !== d) days.push({ day: d, items: [] });
    days[days.length - 1].items.push(a);
  }

  return (
    <>
      <PageHeader
        eyebrow="Company workspace"
        title={ws.name}
        description={`You are ${ws.role === "owner" ? "the owner" : ws.role === "admin" ? "an admin" : "a member"} · ${members.length} member${members.length === 1 ? "" : "s"} · ${wells.length} shared well${wells.length === 1 ? "" : "s"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/workspace" className="btn-glass inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-[13.5px] font-medium">
              <ArrowLeft size={15} /> All workspaces
            </Link>
            <Link href="/well-plot" className="btn-3d inline-flex h-10 items-center gap-1.5 rounded-lg px-3.5 text-[13.5px] font-semibold">
              <FileUp size={15} /> Share a well
            </Link>
          </div>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Wells" subtitle="Shared from the Well Plotter. Open one to see its plots and logs; anyone in the workspace can update its status." bodyClassName="p-0">
            {wells.length ? (
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[760px] text-[13px]">
                  <thead className="bg-panel-2 text-left text-[12px] text-ink-3">
                    <tr>
                      <th className="px-4 py-2 font-medium">Well</th>
                      <th className="px-2 py-2 font-medium">Status</th>
                      <th className="px-2 py-2 text-right font-medium">TD (MD)</th>
                      <th className="px-2 py-2 text-right font-medium">Survey</th>
                      <th className="px-2 py-2 text-right font-medium">Casing</th>
                      <th className="px-2 py-2 font-medium">Logs</th>
                      <th className="px-2 py-2 font-medium">Updated</th>
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {wells.map((w) => (
                      <tr key={w.id} className="border-t border-line align-middle">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-ink">{w.name}</div>
                          <div className="text-[12px] text-ink-3">{[w.field, w.rig].filter(Boolean).join(" · ") || "—"}</div>
                        </td>
                        <td className="px-2">
                          <WellStatusSelect workspaceId={id} wellId={w.id} status={w.status} />
                        </td>
                        <td className="num px-2 text-right text-ink">{fmtFt(w.tdMd)}</td>
                        <td className="num px-2 text-right text-ink-2">{w.stations}</td>
                        <td className="num px-2 text-right text-ink-2">{w.strings}</td>
                        <td className="px-2">{w.hasLogs ? <Badge status="info">LAS</Badge> : <span className="text-ink-3">—</span>}</td>
                        <td className="px-2 text-[12px] text-ink-2">
                          {ago(w.updatedAt, now)}
                          <div className="text-ink-3">{w.updatedByName}</div>
                        </td>
                        <td className="px-4">
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/well-plot?ws=${id}&well=${w.id}`} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium">
                              <ChartSpline size={14} /> Open
                            </Link>
                            <DeleteWell workspaceId={id} wellId={w.id} name={w.name} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-5 text-[13.5px] leading-relaxed text-ink-2">
                No wells yet. Open the{" "}
                <Link href="/well-plot" className="font-medium text-accent hover:underline">
                  Well Plotter
                </Link>
                , enter or import a survey (CSV, casing and tops files, LAS logs), then choose <strong>Share to workspace</strong>.
              </div>
            )}
          </Panel>

          <TrainingPanel workspaceId={id} results={training.results} all={training.all} people={members.map((m) => ({ userId: m.userId, name: m.name }))} ago={(iso) => ago(iso, now)} />

          <Panel title="Activity" subtitle="Who did what, most recent first." icon={<ScrollText size={15} />}>
            {days.length ? (
              <div className="flex flex-col gap-4">
                {days.map((d) => (
                  <section key={d.day}>
                    <div className="mb-1.5 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">{d.day}</div>
                    <ul className="flex flex-col gap-1">
                      {d.items.map((a, i) => (
                        <li key={i} className="flex gap-3 text-[13px]">
                          <span className="num w-12 shrink-0 text-[12px] text-ink-3">{new Date(a.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                          <span className="text-ink-2">
                            <span className="font-medium text-ink">{a.userName}</span> {a.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-ink-3">Nothing yet.</p>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {seats && (
            <Panel title="Team licence" icon={<Sparkles size={15} />}>
              {seats.licence?.active ? (
                <p className="text-[13.5px] leading-relaxed text-ink-2">
                  <span className="font-semibold text-ink">{seats.licence.used} of {seats.licence.seats} seats</span> in use, until{" "}
                  {new Date(seats.licence.until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Seats go to
                  members in the order they joined.
                  {seats.members > seats.licence.seats && ` ${seats.members - seats.licence.seats} member${seats.members - seats.licence.seats === 1 ? " is" : "s are"} beyond the licence and on their own plan.`}{" "}
                  <Link href="/contact?topic=team" className="text-accent hover:underline">
                    Add seats or renew
                  </Link>
                </p>
              ) : (
                <p className="text-[13.5px] leading-relaxed text-ink-2">
                  {seats.licence ? "Your team licence has ended. " : ""}Give every member Pro on one invoice, paid by bank transfer or
                  purchase order.{" "}
                  <Link href="/contact?topic=team" className="text-accent hover:underline">
                    {seats.licence ? "Renew the licence" : "Ask for a quote"}
                  </Link>
                </p>
              )}
            </Panel>
          )}
          <Panel title="Members" subtitle={`${members.length} of up to 100`}>
            <ul className="flex flex-col divide-y divide-line">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent ring-1 ring-inset ring-accent-line">
                    {m.name
                      .split(/\s+/)
                      .map((x) => x[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-medium text-ink">{m.name}</span>
                      {m.you && <span className="text-[11.5px] text-ink-3">(you)</span>}
                    </span>
                    <span className="block truncate text-[12px] text-ink-3">
                      {ROLE_LABEL[m.role]}
                      {m.email ? ` · ${m.email}` : ""}
                    </span>
                  </span>
                  <MemberControls workspaceId={id} userId={m.userId} role={m.role} actor={ws.role} you={m.you} />
                </li>
              ))}
            </ul>
          </Panel>

          {manage && (
            <Panel title="Invite people" subtitle="Send the link to colleagues. They sign in (or create a free account) and join.">
              <InviteForm workspaceId={id} canInviteAdmin={ws.role === "owner"} />
              {invites.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1.5 text-[12px] font-medium text-ink-3">Active links</div>
                  <ul className="flex flex-col gap-1.5">
                    {invites.map((inv) => (
                      <li key={inv.id} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-[12.5px]">
                        <span className="text-ink">{ROLE_LABEL[inv.role]}</span>
                        <span className="text-ink-3">
                          · {inv.uses} joined · expires {new Date(inv.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                        </span>
                        <span className="ml-auto">
                          <RevokeInvite workspaceId={id} inviteId={inv.id} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          )}

          {manage && (
            <Panel title="Settings">
              <RenameForm workspaceId={id} name={ws.name} />
              {ws.role === "owner" && (
                <div className="mt-6 border-t border-line pt-4">
                  <DeleteWorkspaceForm workspaceId={id} name={ws.name} />
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export default function WorkspacePage({ params }: PageProps<"/workspace/[id]">) {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <Panel title="Workspace">
            <AuthFormSkeleton fields={3} />
          </Panel>
        }
      >
        <Workspace params={params} />
      </Suspense>
    </PageContainer>
  );
}
