import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Callout, DataTable } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { AdminTitle, Empty, FilterChips, Pager, SearchBox, ago, cellLink, fmtDate, pageParam, param, requestTime } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { USER_FILTERS, isUserFilter, listUsers } from "@/lib/admin/data";
import { TOTALS } from "@/lib/learn/catalog";

export const instant = false;

export const metadata: Metadata = { title: "People" };

async function People({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  await requireAdmin("/admin/users");
  const sp = await searchParams;
  const q = param(sp.q);
  const filter = isUserFilter(param(sp.filter)) ? (param(sp.filter) as (typeof USER_FILTERS)[number]["id"]) : "all";
  const now = await requestTime();
  const list = await listUsers({ q, filter, page: pageParam(sp.page) }, new Date(now));
  const keep = { q, filter: filter === "all" ? "" : filter };
  return (
    <>
      <AdminTitle title="People" description="Every account: learners, instructors (workspace owners and admins), paying and complimentary Pro." />
      {param(sp.deleted) && <Callout status="good" className="mb-4">The account was deleted.</Callout>}
      <div className="mb-4 flex flex-col gap-3">
        <SearchBox action="/admin/users" q={q} placeholder="Search name, email or account id" hidden={{ filter: keep.filter }} />
        <FilterChips base="/admin/users" current={filter} options={USER_FILTERS} keep={{ q }} />
      </div>
      {list.rows.length ? (
        <DataTable
          columns={[
            { key: "name", label: "Name" },
            { key: "plan", label: "Plan" },
            { key: "status", label: "Status" },
            { key: "learning", label: "Lessons · exams", align: "right" },
            { key: "ws", label: "Workspaces", align: "right" },
            { key: "joined", label: "Joined" },
            { key: "seen", label: "Last seen" },
          ]}
          rows={list.rows.map((u) => ({
            name: (
              <span className="block max-w-[320px]">
                <Link href={`/admin/users/${u.id}`} className={cellLink}>
                  {u.name}
                </Link>
                <span className="block truncate text-[11.5px] text-ink-3">
                  {u.email}
                  {u.country ? ` · ${u.country}` : ""}
                </span>
              </span>
            ),
            plan: u.plan.startsWith("Pro") ? <Badge status="good">{u.plan}</Badge> : <span className="text-ink-3">Free</span>,
            status: (
              <span className="flex flex-wrap gap-1">
                {u.admin && <Badge status="info">Admin</Badge>}
                {u.instructor && <Badge status="info">Instructor</Badge>}
                {u.suspended && <Badge status="critical">Suspended</Badge>}
                {!u.verified && <Badge status="warning">Unconfirmed</Badge>}
              </span>
            ),
            learning: `${u.lessons}/${TOTALS.lessons} · ${u.exams}`,
            ws: u.workspaces || "—",
            joined: fmtDate(u.createdAt),
            seen: ago(u.lastSeenAt, now),
          }))}
        />
      ) : (
        <Empty>No one matches.</Empty>
      )}
      <Pager base="/admin/users" page={list.page} pages={list.pages} total={list.total} keep={keep} />
    </>
  );
}

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<AdminLoading rows={10} />}>
      <People searchParams={searchParams} />
    </Suspense>
  );
}
