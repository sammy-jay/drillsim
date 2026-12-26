import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2 } from "lucide-react";
import { PageContainer, Panel } from "@/components/ui/Panel";
import { AuthFormSkeleton } from "@/components/account/AuthFormSkeleton";
import { AcceptInviteForm } from "@/components/workspace/WorkspaceForms";
import { requireUserDoc } from "@/lib/auth/dal";
import { inviteInfo } from "@/lib/workspace/server";

/**
 * Private, per-user page behind an id nobody can list in advance, so there is no shared
 * shell to prerender: the app shell's current-path hooks render with the request instead.
 */
export const instant = false;

export const metadata: Metadata = { title: "Join a workspace" };

async function Invite({ params }: { params: PageProps<"/workspace/join/[token]">["params"] }) {
  const { token } = await params;
  const user = await requireUserDoc(`/workspace/join/${encodeURIComponent(token)}`);
  const info = await inviteInfo(user, token);
  if (!info) {
    return (
      <Panel title="This invite has expired" subtitle="Invite links work for 7 days and can be withdrawn.">
        <p className="text-[13.5px] text-ink-2">Ask the person who sent it for a new link.</p>
        <Link href="/workspace" className="mt-3 inline-block text-[13.5px] font-medium text-accent hover:underline">
          Your workspaces
        </Link>
      </Panel>
    );
  }
  return (
    <Panel>
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent ring-1 ring-inset ring-accent-line">
          <Building2 size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold tracking-wide text-ink-3 uppercase">Workspace invite</div>
          <h1 className="mt-1 text-[22px] font-semibold tracking-tight text-ink">{info.name}</h1>
          <p className="mt-1 text-[13.5px] text-ink-2">
            {info.invitedBy} invited you to share wells and work together in this workspace. You are joining as {user.name}.
          </p>
          <div className="mt-4">
            {info.already ? (
              <Link href={`/workspace/${info.workspaceId}`} className="btn-3d inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold">
                You are already a member: open it
              </Link>
            ) : (
              <AcceptInviteForm token={token} name={info.name} role={info.role} />
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}

export default function JoinPage({ params }: PageProps<"/workspace/join/[token]">) {
  return (
    <PageContainer>
      <div className="mx-auto max-w-xl pt-6">
        <Suspense
          fallback={
            <Panel>
              <AuthFormSkeleton fields={1} />
            </Panel>
          }
        >
          <Invite params={params} />
        </Suspense>
      </div>
    </PageContainer>
  );
}
