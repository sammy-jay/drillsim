"use client";

import { useActionState, useRef, useState, type ReactNode } from "react";
import { Check, Copy, LogOut, Trash2, UserMinus } from "lucide-react";
import {
  acceptInviteAction,
  createInviteAction,
  createWorkspaceAction,
  deleteWellAction,
  deleteWorkspaceAction,
  removeMemberAction,
  renameWorkspaceAction,
  revokeInviteAction,
  setRoleAction,
  setWellStatusAction,
} from "@/app/actions/workspace";
import { FormMessage, Input, SubmitButton } from "@/components/account/FormFields";
import { cn } from "@/components/ui/Panel";
import { ROLE_LABEL, WELL_STATUS, type Role, type WellStatus } from "@/lib/workspace/types";

type Action = Parameters<typeof useActionState<Awaited<ReturnType<typeof renameWorkspaceAction>>, FormData>>[0];

const small = "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition disabled:opacity-50";

/** A one-button form with hidden fields, showing any error beside it. */
function MiniForm({ action, fields, children, className, confirm }: { action: Action; fields: Record<string, string>; children: (pending: boolean) => ReactNode; className?: string; confirm?: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form
      action={run}
      className={cn("inline-flex items-center gap-2", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children(pending)}
      {state?.message && !state.ok && <span className="text-[12px] text-critical">{state.message}</span>}
    </form>
  );
}

export function CreateWorkspaceForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState(createWorkspaceAction, undefined);
  return (
    <form action={action} className="space-y-3" noValidate>
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label="Workspace name" name="name" placeholder="e.g. Delta Drilling Ltd. or Rig 12 crew" defaultValue={state?.values?.name} hint="Usually your company, asset team or class." />
      <SubmitButton pending={pending}>{first ? "Create your workspace" : "Create workspace"}</SubmitButton>
    </form>
  );
}

export function RenameForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, action, pending] = useActionState(renameWorkspaceAction, undefined);
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label="Name" name="name" defaultValue={name} />
      <SubmitButton pending={pending} variant="secondary">
        Save name
      </SubmitButton>
    </form>
  );
}

export function DeleteWorkspaceForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, action, pending] = useActionState(deleteWorkspaceAction, undefined);
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <FormMessage message={state?.message} ok={state?.ok} />
      <Input label={`Type “${name}” to confirm`} name="confirm" placeholder={name} hint="Deletes the workspace, its shared wells and its activity for everyone. This can't be undone." />
      <SubmitButton pending={pending} variant="danger">
        Delete workspace
      </SubmitButton>
    </form>
  );
}

export function InviteForm({ workspaceId, canInviteAdmin }: { workspaceId: string; canInviteAdmin: boolean }) {
  const [state, action, pending] = useActionState(createInviteAction, undefined);
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  const token = state?.ok ? state.values?.token : undefined;
  const link = token && typeof window !== "undefined" ? `${window.location.origin}/workspace/join/${token}` : "";
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Invite as</span>
          <select name="role" defaultValue="member" className="h-10 rounded-lg border border-line bg-panel-2 px-3 text-[14px] text-ink outline-none focus:border-accent">
            <option value="member">Member: shares and opens wells</option>
            {canInviteAdmin && <option value="admin">Admin: also manages people</option>}
          </select>
        </label>
        <SubmitButton pending={pending} className="h-10">
          Create invite link
        </SubmitButton>
      </form>
      {state?.message && !state.ok && <FormMessage message={state.message} />}
      {link && (
        <div className="rounded-lg border border-line bg-panel-2 p-3">
          <p className="text-[12.5px] text-ink-2">{state?.message} Copy it now: it is only shown once.</p>
          <div className="mt-2 flex gap-2">
            <input ref={linkRef} readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="num h-9 min-w-0 flex-1 rounded-md border border-line bg-panel px-2 text-[12px] text-ink" aria-label="Invite link" />
            <button
              type="button"
              className={cn(small, "btn-glass h-9")}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                } catch {
                  linkRef.current?.select();
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RevokeInvite({ workspaceId, inviteId }: { workspaceId: string; inviteId: string }) {
  return (
    <MiniForm action={revokeInviteAction} fields={{ workspaceId, inviteId }}>
      {(p) => (
        <button type="submit" disabled={p} className={cn(small, "text-ink-2 hover:bg-panel-3 hover:text-critical")}>
          Withdraw
        </button>
      )}
    </MiniForm>
  );
}

export function MemberControls({ workspaceId, userId, role, actor, you }: { workspaceId: string; userId: string; role: Role; actor: Role; you: boolean }) {
  if (you) {
    if (role === "owner") return null;
    return (
      <MiniForm action={removeMemberAction} fields={{ workspaceId, userId }} confirm="Leave this workspace? You'll need a new invite to come back.">
        {(p) => (
          <button type="submit" disabled={p} className={cn(small, "text-ink-2 hover:bg-panel-3 hover:text-critical")}>
            <LogOut size={13} /> Leave
          </button>
        )}
      </MiniForm>
    );
  }
  const canEdit = role !== "owner" && (actor === "owner" || (actor === "admin" && role === "member"));
  if (!canEdit) return null;
  return (
    <div className="flex items-center gap-1">
      {actor === "owner" && (
        <MiniForm action={setRoleAction} fields={{ workspaceId, userId, role: role === "admin" ? "member" : "admin" }}>
          {(p) => (
            <button type="submit" disabled={p} className={cn(small, "text-ink-2 hover:bg-panel-3 hover:text-ink")}>
              {role === "admin" ? "Make member" : "Make admin"}
            </button>
          )}
        </MiniForm>
      )}
      <MiniForm action={removeMemberAction} fields={{ workspaceId, userId }} confirm="Remove this person from the workspace?">
        {(p) => (
          <button type="submit" disabled={p} aria-label="Remove from workspace" title="Remove from workspace" className={cn(small, "text-ink-3 hover:bg-panel-3 hover:text-critical")}>
            <UserMinus size={14} />
          </button>
        )}
      </MiniForm>
    </div>
  );
}

export function WellStatusSelect({ workspaceId, wellId, status }: { workspaceId: string; wellId: string; status: WellStatus }) {
  const [state, action, pending] = useActionState(setWellStatusAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action} className="inline-flex items-center gap-1">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="wellId" value={wellId} />
      <select
        name="status"
        defaultValue={status}
        disabled={pending}
        aria-label="Well status"
        onChange={() => ref.current?.requestSubmit()}
        className="h-8 rounded-md border border-line bg-panel-2 px-2 text-[12.5px] text-ink outline-none focus:border-accent"
      >
        {WELL_STATUS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      {state?.message && !state.ok && <span className="text-[12px] text-critical">{state.message}</span>}
    </form>
  );
}

export function DeleteWell({ workspaceId, wellId, name }: { workspaceId: string; wellId: string; name: string }) {
  return (
    <MiniForm action={deleteWellAction} fields={{ workspaceId, wellId }} confirm={`Remove ${name} from the workspace for everyone?`}>
      {(p) => (
        <button type="submit" disabled={p} aria-label={`Remove ${name}`} title="Remove from workspace" className={cn(small, "text-ink-3 hover:bg-panel-3 hover:text-critical")}>
          <Trash2 size={14} />
        </button>
      )}
    </MiniForm>
  );
}

export function AcceptInviteForm({ token, name, role }: { token: string; name: string; role: Role }) {
  const [state, action, pending] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <FormMessage message={state?.message} ok={state?.ok} />
      <SubmitButton pending={pending}>
        Join {name} as {ROLE_LABEL[role].toLowerCase()}
      </SubmitButton>
    </form>
  );
}
