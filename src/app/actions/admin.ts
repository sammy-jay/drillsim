"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireAdmin, isAdminEmail } from "@/lib/admin/auth";
import { audit, type AuditTarget } from "@/lib/admin/audit";
import type { FormState } from "@/lib/auth/definitions";
import { ProfileSchema } from "@/lib/auth/definitions";
import { toObjectId, usersCollection, type UserDoc } from "@/lib/auth/users";
import { createEmailToken, deleteEmailTokens } from "@/lib/auth/emailTokens";
import { sendVerification } from "@/lib/auth/verify";
import { getBaseUrl } from "@/lib/auth/geo";
import { deleteAccount, sharedOwnedWorkspaces } from "@/lib/auth/accountData";
import { sendEmail } from "@/lib/email/send";
import { accountDeletedEmail, resetPasswordEmail } from "@/lib/email/templates";
import type { Licence } from "@/lib/workspace/licence";
import type { Role } from "@/lib/workspace/types";

/*
 * Changes made from the admin dashboard. Each action re-checks that the caller is an admin,
 * validates its input, makes the change and writes an audit entry. Destructive actions refuse
 * to touch the caller's own account or another admin's.
 */

const DAY = 24 * 60 * 60 * 1000;

class AdminError extends Error {}

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Run a change, turning expected failures into a form message and refreshing the admin pages. */
async function run(fn: (admin: UserDoc) => Promise<string | void>): Promise<NonNullable<FormState>> {
  const admin = await requireAdmin();
  try {
    const message = await fn(admin);
    revalidatePath("/admin", "layout");
    return { ok: true, message: message ?? "Done." };
  } catch (e) {
    if (e instanceof AdminError) return { message: e.message };
    console.error("[admin] action failed", e);
    return { message: "That didn't work. The error has been logged; please try again." };
  }
}

async function db() {
  const d = await getDb();
  return {
    users: await usersCollection(),
    ws: d.collection<{ _id: ObjectId; name: string; licence?: Licence | null }>("workspaces"),
    members: d.collection<{ _id: ObjectId; workspaceId: ObjectId; userId: ObjectId; role: Role; joinedAt: Date }>("workspaceMembers"),
    wells: d.collection<{ workspaceId: ObjectId }>("workspaceWells"),
    invites: d.collection<{ workspaceId: ObjectId }>("workspaceInvites"),
    activity: d.collection<{ workspaceId: ObjectId; at: Date; userId: ObjectId; userName: string; text: string }>("workspaceActivity"),
    results: d.collection<{ workspaceId: ObjectId }>("workspaceResults"),
    certs: d.collection<{ _id: string; userId: ObjectId; name: string; pathTitle: string; revokedAt?: Date | null; revokedReason?: string | null }>("certificates"),
    contact: d.collection<{ _id: ObjectId; name: string; email: string; topic: string; handled: boolean; handledAt?: Date | null; handledBy?: string | null }>("contactRequests"),
    errors: d.collection<{ _id: string; message: string }>("errorLog"),
  };
}

/* ------------------------------------------------------------------ */
/* Lookups and guards                                                  */
/* ------------------------------------------------------------------ */

async function targetUser(fd: FormData) {
  const id = toObjectId(field(fd, "userId"));
  const user = id ? await (await db()).users.findOne({ _id: id }) : null;
  if (!user) throw new AdminError("That account no longer exists.");
  return user;
}

const userTarget = (u: UserDoc): AuditTarget => ({ type: "user", id: u._id.toHexString(), label: `${u.name} <${u.email}>` });

/** Refuse destructive actions on yourself or another admin (remove them from ADMIN_EMAILS first). */
function notSelfOrAdmin(admin: UserDoc, user: UserDoc) {
  if (admin._id.equals(user._id)) throw new AdminError("You can't do that to your own account here.");
  if (isAdminEmail(user.email)) throw new AdminError("That's an admin account. Remove the address from ADMIN_EMAILS first.");
}

async function targetWorkspace(fd: FormData) {
  const id = toObjectId(field(fd, "workspaceId"));
  const ws = id ? await (await db()).ws.findOne({ _id: id }) : null;
  if (!ws) throw new AdminError("That workspace no longer exists.");
  return ws;
}

/** A YYYY-MM-DD end date, read as the end of that day (UTC). Must be in the future and within 5 years. */
function untilDate(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new AdminError("Pick an end date.");
  const until = new Date(`${raw}T23:59:59Z`);
  if (Number.isNaN(until.getTime())) throw new AdminError("That date isn't valid.");
  if (until.getTime() <= Date.now()) throw new AdminError("The end date must be in the future.");
  if (until.getTime() > Date.now() + 5 * 366 * DAY) throw new AdminError("Pick an end date within five years.");
  return until;
}

function reasonText(fd: FormData, required = true) {
  const reason = field(fd, "reason").slice(0, 300);
  if (required && reason.length < 3) throw new AdminError("Add a short reason; it goes in the audit log.");
  return reason;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

export async function adminVerifyEmail(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    if (user.emailVerifiedAt) return "That email is already confirmed.";
    await (await db()).users.updateOne({ _id: user._id }, { $set: { emailVerifiedAt: new Date(), updatedAt: new Date() } });
    await deleteEmailTokens(user._id, "verify");
    await audit(admin, "Marked email confirmed", userTarget(user));
    return "Email marked as confirmed.";
  });
}

export async function adminResendVerification(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    if (user.emailVerifiedAt) throw new AdminError("That email is already confirmed.");
    const sent = await sendVerification(user);
    await audit(admin, "Sent confirmation email", userTarget(user), sent ? "" : "email not configured or failed");
    if (!sent) throw new AdminError("The email couldn't be sent. Check the email settings, or mark the address confirmed instead.");
    return `Confirmation link sent to ${user.email}.`;
  });
}

export async function adminSendReset(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    if (user.suspendedAt) throw new AdminError("The account is suspended. Restore it first.");
    const token = await createEmailToken(user._id, "reset");
    const url = `${await getBaseUrl()}/reset-password?token=${token}`;
    const sent = await sendEmail(resetPasswordEmail(user.email, user.name, url));
    await audit(admin, "Sent password reset", userTarget(user), sent ? "" : "email not sent; link shown to admin");
    if (!sent) return `Email isn't working, so pass this one-time link to them yourself (it expires soon): ${url}`;
    return `Password reset link sent to ${user.email}.`;
  });
}

export async function adminSignOutEverywhere(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    notSelfOrAdmin(admin, user);
    await (await db()).users.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 }, $set: { updatedAt: new Date() } });
    await audit(admin, "Signed out everywhere", userTarget(user));
    return "Signed out on every device.";
  });
}

export async function adminRenameUser(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    const parsed = ProfileSchema.shape.name.safeParse(field(fd, "name"));
    if (!parsed.success) throw new AdminError(parsed.error.issues[0]?.message ?? "Enter a name.");
    if (parsed.data === user.name) return "No change.";
    await (await db()).users.updateOne({ _id: user._id }, { $set: { name: parsed.data, updatedAt: new Date() } });
    await audit(admin, "Renamed account", userTarget(user), `“${user.name}” → “${parsed.data}”`);
    return "Name updated.";
  });
}

export async function adminGrantPro(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    const until = untilDate(field(fd, "until"));
    const reason = reasonText(fd);
    await (await db()).users.updateOne({ _id: user._id }, { $set: { proGrant: { until, reason, by: admin.email, at: new Date() }, updatedAt: new Date() } });
    await audit(admin, "Granted complimentary Pro", userTarget(user), `until ${day(until)}: ${reason}`);
    return `Pro until ${day(until)}.`;
  });
}

export async function adminRevokePro(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    if (!user.proGrant) return "There's no complimentary Pro to end.";
    await (await db()).users.updateOne({ _id: user._id }, { $set: { proGrant: null, updatedAt: new Date() } });
    await audit(admin, "Ended complimentary Pro", userTarget(user));
    return "Complimentary Pro ended.";
  });
}

export async function adminSuspend(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    notSelfOrAdmin(admin, user);
    const reason = reasonText(fd);
    await (await db()).users.updateOne(
      { _id: user._id },
      { $set: { suspendedAt: new Date(), suspendReason: reason, updatedAt: new Date() }, $inc: { sessionVersion: 1 } },
    );
    await deleteEmailTokens(user._id);
    await audit(admin, "Suspended account", userTarget(user), reason);
    return "Account suspended and signed out.";
  });
}

export async function adminUnsuspend(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const user = await targetUser(fd);
    if (!user.suspendedAt) return "The account isn't suspended.";
    await (await db()).users.updateOne({ _id: user._id }, { $set: { suspendedAt: null, suspendReason: null, updatedAt: new Date() } });
    await audit(admin, "Restored account", userTarget(user));
    return "Account restored. They can sign in again.";
  });
}

export async function adminDeleteUser(_s: FormState, fd: FormData): Promise<FormState> {
  const res = await run(async (admin) => {
    const user = await targetUser(fd);
    notSelfOrAdmin(admin, user);
    if (field(fd, "confirm").toLowerCase() !== user.email.toLowerCase()) throw new AdminError("Type the account's email address to confirm.");
    const shared = await sharedOwnedWorkspaces(user);
    if (shared.length) {
      throw new AdminError(`They own ${shared.map((w) => `“${w.name}”`).join(", ")}, which others still use. Make someone else the owner, or delete the workspace, first.`);
    }
    try {
      await deleteAccount(user);
    } catch (e) {
      console.error("[admin] delete account failed", e);
      throw new AdminError("The account couldn't be fully deleted (often the payment provider couldn't be reached to cancel the subscription). Try again.");
    }
    await audit(admin, "Deleted account", userTarget(user), field(fd, "notify") ? "account holder emailed" : "");
    if (field(fd, "notify")) await sendEmail(accountDeletedEmail(user.email, user.name));
  });
  if (res.ok) redirect("/admin/users?deleted=1");
  return res;
}

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

const wsTarget = (w: { _id: ObjectId; name: string }): AuditTarget => ({ type: "workspace", id: w._id.toHexString(), label: w.name });

async function logActivity(workspaceId: ObjectId, text: string) {
  await (await db()).activity.insertOne({ workspaceId, at: new Date(), userId: workspaceId, userName: "DrillSim", text });
}

export async function adminGrantLicence(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const ws = await targetWorkspace(fd);
    const seats = Number(field(fd, "seats"));
    if (!Number.isInteger(seats) || seats < 1 || seats > 1000) throw new AdminError("Seats must be a whole number from 1 to 1000.");
    const until = untilDate(field(fd, "until"));
    const reference = field(fd, "reference").slice(0, 100);
    const licence: Licence = { seats, until, reference: reference || undefined, grantedAt: new Date() };
    await (await db()).ws.updateOne({ _id: ws._id }, { $set: { licence, updatedAt: new Date() } });
    await logActivity(ws._id, `activated a team licence: Pro for ${seats} seat${seats === 1 ? "" : "s"} until ${day(until)}`);
    await audit(admin, ws.licence ? "Changed team licence" : "Granted team licence", wsTarget(ws), `${seats} seats until ${day(until)}${reference ? ` (ref ${reference})` : ""}`);
    return `Licence set: ${seats} seats until ${day(until)}.`;
  });
}

export async function adminEndLicence(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const ws = await targetWorkspace(fd);
    if (!ws.licence) return "There's no licence to end.";
    await (await db()).ws.updateOne({ _id: ws._id }, { $unset: { licence: "" }, $set: { updatedAt: new Date() } });
    await logActivity(ws._id, "ended the team licence");
    await audit(admin, "Ended team licence", wsTarget(ws), reasonText(fd, false));
    return "Licence ended.";
  });
}

export async function adminRenameWorkspace(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const ws = await targetWorkspace(fd);
    const name = field(fd, "name").replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 80) throw new AdminError("Names are 2 to 80 characters.");
    if (name === ws.name) return "No change.";
    await (await db()).ws.updateOne({ _id: ws._id }, { $set: { name, updatedAt: new Date() } });
    await logActivity(ws._id, `renamed the workspace to “${name}”`);
    await audit(admin, "Renamed workspace", wsTarget(ws), `“${ws.name}” → “${name}”`);
    return "Workspace renamed.";
  });
}

export async function adminSetMemberRole(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const ws = await targetWorkspace(fd);
    const role = field(fd, "role") as Role;
    if (!["owner", "admin", "member"].includes(role)) throw new AdminError("Unknown role.");
    const user = await targetUser(fd);
    const c = await db();
    const m = await c.members.findOne({ workspaceId: ws._id, userId: user._id });
    if (!m) throw new AdminError("They're not a member of this workspace.");
    if (m.role === role) return "No change.";
    if (m.role === "owner") throw new AdminError("Make someone else the owner; this person then becomes an admin.");
    if (role === "owner") {
      // Hand over ownership: the old owner stays on as an admin.
      await c.members.updateMany({ workspaceId: ws._id, role: "owner" }, { $set: { role: "admin" } });
      await c.members.updateOne({ _id: m._id }, { $set: { role: "owner" } });
      await logActivity(ws._id, `made ${user.name} the owner`);
    } else {
      await c.members.updateOne({ _id: m._id }, { $set: { role } });
      await logActivity(ws._id, `made ${user.name} ${role === "admin" ? "an admin" : "a member"}`);
    }
    await audit(admin, "Changed member role", wsTarget(ws), `${user.name} <${user.email}>: ${m.role} → ${role}`);
    return role === "owner" ? `${user.name} now owns the workspace.` : "Role changed.";
  });
}

export async function adminRemoveMember(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const ws = await targetWorkspace(fd);
    const id = toObjectId(field(fd, "userId"));
    if (!id) throw new AdminError("Unknown member.");
    const c = await db();
    const m = await c.members.findOne({ workspaceId: ws._id, userId: id });
    if (!m) return "They're no longer a member.";
    if (m.role === "owner") throw new AdminError("The owner can't be removed. Make someone else the owner first, or delete the workspace.");
    const user = await c.users.findOne({ _id: id }, { projection: { name: 1, email: 1 } });
    await c.members.deleteOne({ _id: m._id });
    await logActivity(ws._id, `removed ${user?.name ?? "a member"}`);
    await audit(admin, "Removed member", wsTarget(ws), user ? `${user.name} <${user.email}>` : id.toHexString());
    return "Member removed.";
  });
}

export async function adminDeleteWorkspace(_s: FormState, fd: FormData): Promise<FormState> {
  const res = await run(async (admin) => {
    const ws = await targetWorkspace(fd);
    if (field(fd, "confirm") !== ws.name) throw new AdminError("Type the workspace name exactly to confirm.");
    const c = await db();
    const members = await c.members.countDocuments({ workspaceId: ws._id });
    const scope = { workspaceId: ws._id };
    await Promise.all([c.wells.deleteMany(scope), c.invites.deleteMany(scope), c.activity.deleteMany(scope), c.results.deleteMany(scope), c.members.deleteMany(scope)]);
    await c.ws.deleteOne({ _id: ws._id });
    await audit(admin, "Deleted workspace", wsTarget(ws), `${members} member${members === 1 ? "" : "s"}${ws.licence ? `, licence ${ws.licence.seats} seats` : ""}`);
  });
  if (res.ok) redirect("/admin/workspaces?deleted=1");
  return res;
}

/* ------------------------------------------------------------------ */
/* Certificates, messages, errors                                      */
/* ------------------------------------------------------------------ */

export async function adminRevokeCertificate(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const c = await db();
    const cert = await c.certs.findOne({ _id: field(fd, "code") });
    if (!cert) throw new AdminError("That certificate no longer exists.");
    if (cert.revokedAt) return "It's already withdrawn.";
    const reason = reasonText(fd);
    await c.certs.updateOne({ _id: cert._id }, { $set: { revokedAt: new Date(), revokedReason: reason } });
    await audit(admin, "Withdrew certificate", { type: "certificate", id: cert._id, label: `${cert.pathTitle}, ${cert.name}` }, reason);
    return "Certificate withdrawn. The verification page now says so.";
  });
}

export async function adminRestoreCertificate(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const c = await db();
    const cert = await c.certs.findOne({ _id: field(fd, "code") });
    if (!cert) throw new AdminError("That certificate no longer exists.");
    if (!cert.revokedAt) return "It isn't withdrawn.";
    await c.certs.updateOne({ _id: cert._id }, { $set: { revokedAt: null, revokedReason: null } });
    await audit(admin, "Restored certificate", { type: "certificate", id: cert._id, label: `${cert.pathTitle}, ${cert.name}` });
    return "Certificate restored.";
  });
}

export async function adminSetMessageHandled(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const id = toObjectId(field(fd, "messageId"));
    const c = await db();
    const msg = id ? await c.contact.findOne({ _id: id }) : null;
    if (!msg) throw new AdminError("That message no longer exists.");
    const handled = field(fd, "handled") === "1";
    await c.contact.updateOne({ _id: msg._id }, { $set: handled ? { handled: true, handledAt: new Date(), handledBy: admin.email } : { handled: false, handledAt: null, handledBy: null } });
    await audit(admin, handled ? "Marked message handled" : "Reopened message", { type: "message", id: msg._id.toHexString(), label: `${msg.topic} from ${msg.name} <${msg.email}>` });
    return handled ? "Marked handled." : "Reopened.";
  });
}

export async function adminDeleteError(_s: FormState, fd: FormData): Promise<FormState> {
  return run(async (admin) => {
    const c = await db();
    const all = field(fd, "all") === "1";
    if (all) {
      const { deletedCount } = await c.errors.deleteMany({});
      await audit(admin, "Cleared error log", { type: "error", id: "*", label: "All errors" }, `${deletedCount} entries`);
      return `Cleared ${deletedCount} entr${deletedCount === 1 ? "y" : "ies"}.`;
    }
    const id = field(fd, "errorId");
    const err = await c.errors.findOne({ _id: id });
    if (!err) return "Already gone.";
    await c.errors.deleteOne({ _id: id });
    await audit(admin, "Dismissed error", { type: "error", id, label: err.message.slice(0, 120) });
    return "Dismissed.";
  });
}
