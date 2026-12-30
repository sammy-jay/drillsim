import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { ActionForm } from "@/components/admin/ActionForm";
import { AdminTitle, Empty, FilterChips, Pager, ago, cellLink, fmtDateTime, pageParam, param, requestTime } from "@/components/admin/ui";
import { adminSetMessageHandled } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/admin/auth";
import { listMessages } from "@/lib/admin/data";
import { toObjectId } from "@/lib/auth/users";

export const instant = false;

export const metadata: Metadata = { title: "Messages" };

const STATUS = [
  { id: "open", label: "Open" },
  { id: "handled", label: "Handled" },
  { id: "all", label: "All" },
] as const;

async function Messages({ searchParams }: { searchParams: PageProps<"/admin/messages">["searchParams"] }) {
  await requireAdmin("/admin/messages");
  const sp = await searchParams;
  const raw = param(sp.status);
  const status = raw === "handled" || raw === "all" ? raw : "open";
  const now = await requestTime();
  const list = await listMessages({ status, page: pageParam(sp.page) });
  return (
    <>
      <AdminTitle title="Messages" description="Contact-form messages: sales and team enquiries, support and data requests. Reply from your own email; mark them handled here." />
      <div className="mb-4">
        <FilterChips base="/admin/messages" name="status" current={status} options={STATUS} fallback="open" />
      </div>
      {list.rows.length ? (
        <div className="space-y-3">
          {list.rows.map((m) => {
            const reply = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.topic} (DrillSim)`)}`;
            return (
              <Panel
                key={m.id}
                title={m.topic}
                subtitle={`${fmtDateTime(m.createdAt)} · ${ago(m.createdAt, now)}`}
                actions={m.handled ? <Badge status="good">Handled</Badge> : <Badge status="warning">Open</Badge>}
              >
                <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
                  <span>
                    <b className="font-medium text-ink">{m.name}</b> · {m.email}
                  </span>
                  {m.organisation && <span>{m.organisation}</span>}
                  {m.teamSize && <span>Team size: {m.teamSize}</span>}
                  {m.userId && toObjectId(m.userId) && (
                    <Link href={`/admin/users/${m.userId}`} className={cellLink}>
                      Their account →
                    </Link>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">{m.message}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <a href={reply} className="btn-glass inline-flex h-8 items-center rounded-lg px-2.5 text-[12.5px] font-semibold">
                    Reply by email
                  </a>
                  <ActionForm action={adminSetMessageHandled} fields={{ messageId: m.id, handled: m.handled ? "0" : "1" }} submit={m.handled ? "Reopen" : "Mark handled"} variant={m.handled ? "quiet" : "primary"} inline />
                  {m.handled && m.handledBy && (
                    <span className="text-[12px] text-ink-3">
                      by {m.handledBy}, {ago(m.handledAt, now)}
                    </span>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <Empty>{status === "open" ? "Nothing waiting." : "No messages."}</Empty>
      )}
      <Pager base="/admin/messages" page={list.page} pages={list.pages} total={list.total} keep={{ status: status === "open" ? "" : status }} />
    </>
  );
}

export default function MessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Messages searchParams={searchParams} />
    </Suspense>
  );
}
