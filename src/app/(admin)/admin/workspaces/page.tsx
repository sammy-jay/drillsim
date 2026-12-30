import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Callout, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { AdminTitle, Empty, FilterChips, Pager, SearchBox, ago, cellLink, fmtDate, pageParam, param, requestTime } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { WORKSPACE_FILTERS, isWorkspaceFilter, listWorkspaces } from "@/lib/admin/data";

export const instant = false;

export const metadata: Metadata = { title: "Workspaces" };

async function Workspaces({ searchParams }: { searchParams: PageProps<"/admin/workspaces">["searchParams"] }) {
  await requireAdmin("/admin/workspaces");
  const sp = await searchParams;
  const q = param(sp.q);
  const raw = param(sp.filter);
  const filter = isWorkspaceFilter(raw) ? raw : "all";
  const now = await requestTime();
  const list = await listWorkspaces({ q, filter, page: pageParam(sp.page) }, new Date(now));
  const keep = { q, filter: filter === "all" ? "" : filter };
  return (
    <>
      <AdminTitle title="Company workspaces" description="Teams, classes and companies: owners, members, shared wells, scored drills and team licences." />
      {param(sp.deleted) && <Callout status="good" className="mb-4">The workspace was deleted.</Callout>}
      <div className="mb-4 flex flex-col gap-3">
        <SearchBox action="/admin/workspaces" q={q} placeholder="Search workspace name or id" hidden={{ filter: keep.filter }} />
        <FilterChips base="/admin/workspaces" current={filter} options={WORKSPACE_FILTERS} keep={{ q }} />
      </div>
      {list.rows.length ? (
        <DataTable
          columns={[
            { key: "name", label: "Workspace" },
            { key: "owner", label: "Owner" },
            { key: "members", label: "Members", align: "right" },
            { key: "wells", label: "Wells", align: "right" },
            { key: "attempts", label: "Drills", align: "right" },
            { key: "licence", label: "Licence" },
            { key: "created", label: "Created" },
          ]}
          rows={list.rows.map((w) => ({
            name: (
              <Link href={`/admin/workspaces/${w.id}`} className={cellLink}>
                {w.name}
              </Link>
            ),
            owner: w.owner ? (
              <Link href={`/admin/users/${w.owner.id}`} className="text-ink-2 hover:text-ink hover:underline">
                {w.owner.name}
                <span className="block text-[11.5px] text-ink-3">{w.owner.email}</span>
              </Link>
            ) : (
              <span className="text-ink-3">—</span>
            ),
            members: w.members,
            wells: w.wells,
            attempts: w.attempts ? (
              <span title={`Last ${ago(w.lastAttempt, now)}`}>{w.attempts}</span>
            ) : (
              "—"
            ),
            licence: w.licence ? (
              w.licence.active ? (
                <Badge status={w.members > w.licence.seats ? "warning" : "good"}>
                  {w.licence.seats} seats · to {fmtDate(w.licence.until)}
                </Badge>
              ) : (
                <Badge status="info">Ended {fmtDate(w.licence.until)}</Badge>
              )
            ) : (
              <span className="text-ink-3">—</span>
            ),
            created: fmtDate(w.createdAt),
          }))}
        />
      ) : (
        <Empty>No workspaces match.</Empty>
      )}
      <Pager base="/admin/workspaces" page={list.page} pages={list.pages} total={list.total} keep={keep} />
    </>
  );
}

export default function WorkspacesPage({ searchParams }: PageProps<"/admin/workspaces">) {
  return (
    <Suspense fallback={<AdminLoading rows={10} />}>
      <Workspaces searchParams={searchParams} />
    </Suspense>
  );
}
