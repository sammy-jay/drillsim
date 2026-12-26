import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Building2, Users } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/ui/Panel";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { CreateWorkspaceForm } from "@/components/workspace/WorkspaceForms";
import { requireUserDoc } from "@/lib/auth/dal";
import { listMyWorkspaces } from "@/lib/workspace/server";
import { ROLE_LABEL } from "@/lib/workspace/types";

export const metadata: Metadata = { title: "Company workspaces" };

async function Workspaces() {
  const user = await requireUserDoc("/workspace");
  const list = await listMyWorkspaces(user);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel title="Your workspaces" subtitle={list.length ? `${list.length} workspace${list.length === 1 ? "" : "s"}` : "You are not in a workspace yet."}>
        {list.length ? (
          <ul className="grid gap-2">
            {list.map((w) => (
              <li key={w.id}>
                <Link href={`/workspace/${w.id}`} className="surface-3d flex items-center gap-3 rounded-xl border border-line p-4 transition hover:border-accent-line">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent ring-1 ring-inset ring-accent-line">
                    <Building2 size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-ink">{w.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-ink-3">
                      <span>{ROLE_LABEL[w.role]}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={12} /> {w.members}
                      </span>
                      <span>
                        {w.wells} well{w.wells === 1 ? "" : "s"}
                      </span>
                    </span>
                  </span>
                  <ArrowRight size={16} className="text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13.5px] leading-relaxed text-ink-2">
            A workspace is a shared space for a company, asset team or class. Members share wells from the Well Plotter (survey,
            casing, tops and LAS logs), open each other&apos;s wells, track their status, and see what changed in the activity feed.
            Got an invite link? Open it while signed in to join.
          </p>
        )}
      </Panel>
      <Panel title="New workspace" subtitle="You become its owner and can invite colleagues with a link.">
        <CreateWorkspaceForm first={!list.length} />
      </Panel>
    </div>
  );
}

export default function WorkspacesPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Company"
        title="Company workspaces"
        description="Share wells with your team: one library of surveys, casing programmes, formation tops and logs, with roles and an activity feed."
      />
      <Suspense
        fallback={
          <Panel title="Your workspaces">
            <AuthFormSkeleton fields={2} />
          </Panel>
        }
      >
        <Workspaces />
      </Suspense>
    </PageContainer>
  );
}
