"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth/definitions";
import { requireUserDoc } from "@/lib/auth/dal";
import {
  WorkspaceError,
  acceptInvite,
  createInvite,
  createWorkspace,
  deleteWell,
  deleteWorkspace,
  getWorkspace,
  removeMember,
  renameWorkspace,
  revokeInvite,
  setMemberRole,
  setWellStatus,
} from "@/lib/workspace/server";
import type { Role } from "@/lib/workspace/types";
import { VERIFY_FIRST, isVerified } from "@/lib/auth/users";
import { hit, tooMany } from "@/lib/security/rateLimit";

/*
 * Form actions for company workspaces. Each one re-reads the user from the session and the
 * workspace layer checks their role, so a crafted form can't act on someone else's workspace.
 */

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "");

/** Run a change and turn expected failures into a message for the form. */
async function attempt(fn: () => Promise<FormState | void>, path?: string): Promise<NonNullable<FormState>> {
  try {
    const out = await fn();
    if (path) revalidatePath(path);
    return out ?? { ok: true };
  } catch (e) {
    if (e instanceof WorkspaceError) return { message: e.message };
    // redirect() throws a control-flow error that must reach Next.
    throw e;
  }
}

export async function createWorkspaceAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  if (!isVerified(user)) return { message: VERIFY_FIRST, values: { name: field(fd, "name") } };
  const limit = await hit(`ws-create:${user._id.toHexString()}`, 10, 24 * 60);
  if (!limit.ok) return { message: tooMany(limit), values: { name: field(fd, "name") } };
  let id = "";
  const res = await attempt(async () => {
    id = await createWorkspace(user, field(fd, "name"));
  });
  if (id) redirect(`/workspace/${id}`);
  return { ...res, values: { name: field(fd, "name") } };
}

export async function renameWorkspaceAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  return attempt(async () => {
    await renameWorkspace(user, id, field(fd, "name"));
    return { ok: true, message: "Name saved." };
  }, `/workspace/${id}`);
}

export async function deleteWorkspaceAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  const ws = await getWorkspace(user, id);
  if (!ws) return { message: "Workspace not found." };
  if (field(fd, "confirm").trim() !== ws.name) return { message: "Type the workspace name exactly to confirm." };
  const res = await attempt(() => deleteWorkspace(user, id));
  if (res.ok) redirect("/workspace");
  return res;
}

export async function createInviteAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  if (!isVerified(user)) return { message: VERIFY_FIRST };
  const limit = await hit(`invite:${user._id.toHexString()}`, 20, 60);
  if (!limit.ok) return { message: tooMany(limit) };
  return attempt(async () => {
    const token = await createInvite(user, id, field(fd, "role") as Role);
    return { ok: true, message: "Invite link ready. It works for 7 days, for as many people as you send it to.", values: { token } };
  }, `/workspace/${id}`);
}

export async function revokeInviteAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  return attempt(() => revokeInvite(user, id, field(fd, "inviteId")), `/workspace/${id}`);
}

export async function setRoleAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  return attempt(() => setMemberRole(user, id, field(fd, "userId"), field(fd, "role") as Role), `/workspace/${id}`);
}

export async function removeMemberAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  const target = field(fd, "userId");
  const res = await attempt(() => removeMember(user, id, target), `/workspace/${id}`);
  if (res.ok && target === user._id.toHexString()) redirect("/workspace");
  return res;
}

export async function acceptInviteAction(_s: FormState, fd: FormData): Promise<FormState> {
  const token = field(fd, "token");
  const user = await requireUserDoc(`/workspace/join/${encodeURIComponent(token)}`);
  const limit = await hit(`invite-accept:${user._id.toHexString()}`, 20, 60);
  if (!limit.ok) return { message: tooMany(limit) };
  let id = "";
  const res = await attempt(async () => {
    id = await acceptInvite(user, token);
  });
  if (id) redirect(`/workspace/${id}`);
  return res;
}

export async function setWellStatusAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  return attempt(() => setWellStatus(user, id, field(fd, "wellId"), field(fd, "status")), `/workspace/${id}`);
}

export async function deleteWellAction(_s: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUserDoc("/workspace");
  const id = field(fd, "workspaceId");
  return attempt(() => deleteWell(user, id, field(fd, "wellId")), `/workspace/${id}`);
}
