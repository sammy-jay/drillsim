import "server-only";
import { createHash, randomBytes } from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { toObjectId, usersCollection, type UserDoc } from "@/lib/auth/users";
import {
  LIMITS,
  canManage,
  cleanText,
  isWellStatus,
  sanitizeWellData,
  tdOf,
  type Role,
  type SharedWellData,
  type WellStatus,
  type WellSummary,
  type WorkspaceSummary,
} from "./types";
import { RESULT_LIMITS, activityText, sanitizeResult, type ResultInput, type ResultView } from "@/lib/training/results";

/*
 * Company workspaces in MongoDB. Every function that reads or changes a workspace takes the
 * acting user and checks their membership and role itself: callers never get to skip it.
 *
 *   workspaces          { name, createdBy, createdAt, updatedAt }
 *   workspaceMembers    { workspaceId, userId, role, joinedAt }
 *   workspaceInvites    { workspaceId, tokenHash, role, createdBy, createdAt, expiresAt, uses, revoked }
 *   workspaceWells      { workspaceId, name, field, rig, status, data, size, createdBy, updatedBy, updatedByName, … }
 *   workspaceActivity   { workspaceId, at, userId, userName, text }
 *   workspaceResults    { workspaceId, userId, userName, at, scenario, score, passed, seconds, summary, parts, faults }
 */

type WorkspaceDoc = { _id: ObjectId; name: string; createdBy: ObjectId; createdAt: Date; updatedAt: Date };
type MemberDoc = { _id?: ObjectId; workspaceId: ObjectId; userId: ObjectId; role: Role; joinedAt: Date };
type InviteDoc = {
  _id?: ObjectId;
  workspaceId: ObjectId;
  tokenHash: string;
  role: Exclude<Role, "owner">;
  createdBy: ObjectId;
  createdAt: Date;
  expiresAt: Date;
  uses: number;
  revoked?: boolean;
};
type WellDoc = {
  _id?: ObjectId;
  workspaceId: ObjectId;
  name: string;
  field: string;
  rig: string;
  status: WellStatus;
  data: SharedWellData;
  size: number;
  createdBy: ObjectId;
  updatedBy: ObjectId;
  updatedByName: string;
  createdAt: Date;
  updatedAt: Date;
};
type ActivityDoc = { _id?: ObjectId; workspaceId: ObjectId; at: Date; userId: ObjectId; userName: string; text: string };
type ResultDoc = ResultInput & { _id?: ObjectId; workspaceId: ObjectId; userId: ObjectId; userName: string; at: Date };

export class WorkspaceError extends Error {}

const INVITE_DAYS = 7;

async function cols() {
  const db = await getDb();
  return {
    ws: db.collection<WorkspaceDoc>("workspaces"),
    members: db.collection<MemberDoc>("workspaceMembers"),
    invites: db.collection<InviteDoc>("workspaceInvites"),
    wells: db.collection<WellDoc>("workspaceWells"),
    activity: db.collection<ActivityDoc>("workspaceActivity"),
    results: db.collection<ResultDoc>("workspaceResults"),
  };
}

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** The caller's role in a workspace, or null when they are not a member (or the id is bad). */
export async function roleIn(user: UserDoc, workspaceId: string): Promise<{ id: ObjectId; role: Role } | null> {
  const id = toObjectId(workspaceId);
  if (!id) return null;
  const m = await (await cols()).members.findOne({ workspaceId: id, userId: user._id });
  return m ? { id, role: m.role } : null;
}

async function need(user: UserDoc, workspaceId: string, manage = false) {
  const r = await roleIn(user, workspaceId);
  if (!r) throw new WorkspaceError("You are not a member of this workspace.");
  if (manage && !canManage(r.role)) throw new WorkspaceError("Only owners and admins can do that.");
  return r;
}

async function log(workspaceId: ObjectId, user: UserDoc, text: string) {
  await (await cols()).activity.insertOne({ workspaceId, at: new Date(), userId: user._id, userName: user.name, text: text.slice(0, 240) });
}

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

export async function listMyWorkspaces(user: UserDoc): Promise<WorkspaceSummary[]> {
  const c = await cols();
  const mine = await c.members.find({ userId: user._id }).toArray();
  if (!mine.length) return [];
  const ids = mine.map((m) => m.workspaceId);
  const [docs, memberCounts, wellCounts] = await Promise.all([
    c.ws.find({ _id: { $in: ids } }).toArray(),
    c.members.aggregate<{ _id: ObjectId; n: number }>([{ $match: { workspaceId: { $in: ids } } }, { $group: { _id: "$workspaceId", n: { $sum: 1 } } }]).toArray(),
    c.wells.aggregate<{ _id: ObjectId; n: number }>([{ $match: { workspaceId: { $in: ids } } }, { $group: { _id: "$workspaceId", n: { $sum: 1 } } }]).toArray(),
  ]);
  const count = (list: { _id: ObjectId; n: number }[], id: ObjectId) => list.find((x) => x._id.equals(id))?.n ?? 0;
  return docs
    .map((w) => ({
      id: w._id.toHexString(),
      name: w.name,
      role: mine.find((m) => m.workspaceId.equals(w._id))!.role,
      members: count(memberCounts, w._id),
      wells: count(wellCounts, w._id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createWorkspace(user: UserDoc, rawName: string) {
  const name = cleanText(rawName);
  if (name.length < 2) throw new WorkspaceError("Give the workspace a name of at least 2 characters.");
  const c = await cols();
  const owned = await c.members.countDocuments({ userId: user._id, role: "owner" });
  if (owned >= LIMITS.workspacesOwned) throw new WorkspaceError(`You can own up to ${LIMITS.workspacesOwned} workspaces.`);
  const now = new Date();
  const { insertedId } = await c.ws.insertOne({ _id: new ObjectId(), name, createdBy: user._id, createdAt: now, updatedAt: now });
  await c.members.insertOne({ workspaceId: insertedId, userId: user._id, role: "owner", joinedAt: now });
  await log(insertedId, user, `created the workspace “${name}”`);
  return insertedId.toHexString();
}

export async function getWorkspace(user: UserDoc, workspaceId: string) {
  const r = await roleIn(user, workspaceId);
  if (!r) return null;
  const doc = await (await cols()).ws.findOne({ _id: r.id });
  return doc ? { id: workspaceId, name: doc.name, role: r.role, createdAt: doc.createdAt.toISOString() } : null;
}

export async function renameWorkspace(user: UserDoc, workspaceId: string, rawName: string) {
  const r = await need(user, workspaceId, true);
  const name = cleanText(rawName);
  if (name.length < 2) throw new WorkspaceError("Give the workspace a name of at least 2 characters.");
  await (await cols()).ws.updateOne({ _id: r.id }, { $set: { name, updatedAt: new Date() } });
  await log(r.id, user, `renamed the workspace to “${name}”`);
}

export async function deleteWorkspace(user: UserDoc, workspaceId: string) {
  const r = await need(user, workspaceId);
  if (r.role !== "owner") throw new WorkspaceError("Only the owner can delete the workspace.");
  const c = await cols();
  await Promise.all([
    c.wells.deleteMany({ workspaceId: r.id }),
    c.invites.deleteMany({ workspaceId: r.id }),
    c.activity.deleteMany({ workspaceId: r.id }),
    c.results.deleteMany({ workspaceId: r.id }),
    c.members.deleteMany({ workspaceId: r.id }),
  ]);
  await c.ws.deleteOne({ _id: r.id });
}

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

export type MemberView = { userId: string; name: string; email: string | null; role: Role; joinedAt: string; you: boolean };

export async function listMembers(user: UserDoc, workspaceId: string): Promise<MemberView[]> {
  const r = await need(user, workspaceId);
  const members = await (await cols()).members.find({ workspaceId: r.id }).toArray();
  const users = await (await usersCollection()).find({ _id: { $in: members.map((m) => m.userId) } }, { projection: { name: 1, email: 1 } }).toArray();
  const order: Record<Role, number> = { owner: 0, admin: 1, member: 2 };
  return members
    .map((m) => {
      const u = users.find((x) => x._id.equals(m.userId));
      return {
        userId: m.userId.toHexString(),
        name: u?.name ?? "Former user",
        // Addresses are shown to the people who manage the team.
        email: canManage(r.role) || m.userId.equals(user._id) ? (u?.email ?? null) : null,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
        you: m.userId.equals(user._id),
      };
    })
    .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));
}

export async function setMemberRole(user: UserDoc, workspaceId: string, memberId: string, role: Role) {
  const r = await need(user, workspaceId, true);
  const target = toObjectId(memberId);
  if (!target || role === "owner") throw new WorkspaceError("That role can't be given here.");
  const c = await cols();
  const m = await c.members.findOne({ workspaceId: r.id, userId: target });
  if (!m) throw new WorkspaceError("That person is not a member.");
  if (m.role === "owner") throw new WorkspaceError("The owner's role can't be changed.");
  // Admins manage members; only the owner promotes or demotes admins.
  if (r.role !== "owner" && (m.role === "admin" || role === "admin")) throw new WorkspaceError("Only the owner can change who is an admin.");
  await c.members.updateOne({ _id: m._id }, { $set: { role } });
  const u = await (await usersCollection()).findOne({ _id: target }, { projection: { name: 1 } });
  await log(r.id, user, `made ${u?.name ?? "a member"} ${role === "admin" ? "an admin" : "a member"}`);
}

export async function removeMember(user: UserDoc, workspaceId: string, memberId: string) {
  const target = toObjectId(memberId);
  if (!target) throw new WorkspaceError("Unknown member.");
  const self = target.equals(user._id);
  const r = await need(user, workspaceId, !self);
  const c = await cols();
  const m = await c.members.findOne({ workspaceId: r.id, userId: target });
  if (!m) return;
  if (m.role === "owner") throw new WorkspaceError(self ? "The owner can't leave. Delete the workspace instead." : "The owner can't be removed.");
  if (!self && r.role !== "owner" && m.role === "admin") throw new WorkspaceError("Only the owner can remove an admin.");
  await c.members.deleteOne({ _id: m._id });
  const u = self ? user : await (await usersCollection()).findOne({ _id: target }, { projection: { name: 1 } });
  await log(r.id, user, self ? "left the workspace" : `removed ${u?.name ?? "a member"}`);
}

/* ------------------------------------------------------------------ */
/* Invites                                                             */
/* ------------------------------------------------------------------ */

export type InviteView = { id: string; role: Role; createdAt: string; expiresAt: string; uses: number };

/** A new invite link token. Only its hash is stored, so the link is shown once. */
export async function createInvite(user: UserDoc, workspaceId: string, role: Role) {
  const r = await need(user, workspaceId, true);
  if (role !== "admin" && role !== "member") throw new WorkspaceError("Invites are for admins or members.");
  if (role === "admin" && r.role !== "owner") throw new WorkspaceError("Only the owner can invite admins.");
  const token = randomBytes(24).toString("base64url");
  const now = new Date();
  await (await cols()).invites.insertOne({
    workspaceId: r.id,
    tokenHash: hashToken(token),
    role,
    createdBy: user._id,
    createdAt: now,
    expiresAt: new Date(now.getTime() + INVITE_DAYS * 86_400_000),
    uses: 0,
  });
  await log(r.id, user, `created an invite link for ${role === "admin" ? "admins" : "members"}`);
  return token;
}

export async function listInvites(user: UserDoc, workspaceId: string): Promise<InviteView[]> {
  const r = await need(user, workspaceId, true);
  const list = await (await cols()).invites
    .find({ workspaceId: r.id, revoked: { $ne: true }, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();
  return list.map((i) => ({ id: i._id!.toHexString(), role: i.role, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt.toISOString(), uses: i.uses }));
}

export async function revokeInvite(user: UserDoc, workspaceId: string, inviteId: string) {
  const r = await need(user, workspaceId, true);
  const id = toObjectId(inviteId);
  if (!id) return;
  await (await cols()).invites.updateOne({ _id: id, workspaceId: r.id }, { $set: { revoked: true } });
}

async function liveInvite(token: string) {
  if (typeof token !== "string" || token.length < 20 || token.length > 64) return null;
  return (await cols()).invites.findOne({ tokenHash: hashToken(token), revoked: { $ne: true }, expiresAt: { $gt: new Date() } });
}

/** What an invite link opens, for the page that asks the visitor to accept it. */
export async function inviteInfo(user: UserDoc, token: string) {
  const inv = await liveInvite(token);
  if (!inv) return null;
  const c = await cols();
  const [ws, by, member] = await Promise.all([
    c.ws.findOne({ _id: inv.workspaceId }),
    (await usersCollection()).findOne({ _id: inv.createdBy }, { projection: { name: 1 } }),
    c.members.findOne({ workspaceId: inv.workspaceId, userId: user._id }),
  ]);
  if (!ws) return null;
  return { workspaceId: ws._id.toHexString(), name: ws.name, role: inv.role, invitedBy: by?.name ?? "A colleague", already: !!member };
}

export async function acceptInvite(user: UserDoc, token: string) {
  const inv = await liveInvite(token);
  if (!inv) throw new WorkspaceError("This invite link has expired or been withdrawn. Ask for a new one.");
  const c = await cols();
  const already = await c.members.findOne({ workspaceId: inv.workspaceId, userId: user._id });
  if (already) return inv.workspaceId.toHexString();
  if ((await c.members.countDocuments({ workspaceId: inv.workspaceId })) >= LIMITS.members) throw new WorkspaceError("This workspace is full.");
  await c.members.updateOne(
    { workspaceId: inv.workspaceId, userId: user._id },
    { $setOnInsert: { workspaceId: inv.workspaceId, userId: user._id, role: inv.role, joinedAt: new Date() } },
    { upsert: true },
  );
  await c.invites.updateOne({ _id: inv._id }, { $inc: { uses: 1 } });
  await log(inv.workspaceId, user, `joined as ${inv.role === "admin" ? "an admin" : "a member"}`);
  return inv.workspaceId.toHexString();
}

/* ------------------------------------------------------------------ */
/* Wells                                                               */
/* ------------------------------------------------------------------ */

const summaryOf = (w: WellDoc & { _id: ObjectId }): WellSummary => ({
  id: w._id.toHexString(),
  name: w.name,
  field: w.field,
  rig: w.rig,
  status: w.status,
  tdMd: tdOf(w.data),
  stations: w.data.rows.length,
  strings: w.data.casing.length,
  hasLogs: !!w.data.logs,
  updatedAt: w.updatedAt.toISOString(),
  updatedByName: w.updatedByName,
});

export async function listWells(user: UserDoc, workspaceId: string): Promise<WellSummary[]> {
  const r = await need(user, workspaceId);
  const list = await (await cols()).wells
    .find({ workspaceId: r.id }, { projection: { "data.logs.curves": 0, "data.logs.depth": 0 } })
    .sort({ updatedAt: -1 })
    .limit(LIMITS.wells)
    .toArray();
  return list.map((w) => summaryOf(w as WellDoc & { _id: ObjectId }));
}

export async function getWell(user: UserDoc, workspaceId: string, wellId: string) {
  const r = await need(user, workspaceId);
  const id = toObjectId(wellId);
  if (!id) return null;
  const c = await cols();
  const [w, ws] = await Promise.all([c.wells.findOne({ _id: id, workspaceId: r.id }), c.ws.findOne({ _id: r.id }, { projection: { name: 1 } })]);
  return w ? { ...summaryOf(w as WellDoc & { _id: ObjectId }), wsName: ws?.name ?? "workspace", data: w.data } : null;
}

/** Share a well (or update the shared copy). Any member may share; the change is logged. */
export async function saveWell(
  user: UserDoc,
  workspaceId: string,
  input: { wellId?: unknown; name?: unknown; field?: unknown; rig?: unknown; status?: unknown; data?: unknown },
) {
  const r = await need(user, workspaceId);
  const data = sanitizeWellData(input.data);
  if (!data) throw new WorkspaceError("The well needs at least one survey station.");
  const size = JSON.stringify(data).length;
  if (size > LIMITS.wellBytes) throw new WorkspaceError("This well is too large to share. Remove some log curves and try again.");
  const name = cleanText(input.name) || data.wellName || "Untitled well";
  const meta = { name, field: cleanText(input.field), rig: cleanText(input.rig), status: isWellStatus(input.status) ? input.status : "planned" };
  const c = await cols();
  const now = new Date();
  const id = typeof input.wellId === "string" ? toObjectId(input.wellId) : null;
  if (id) {
    const res = await c.wells.updateOne({ _id: id, workspaceId: r.id }, { $set: { ...meta, data, size, updatedBy: user._id, updatedByName: user.name, updatedAt: now } });
    if (res.matchedCount) {
      await log(r.id, user, `updated the well ${name}`);
      return id.toHexString();
    }
  }
  if ((await c.wells.countDocuments({ workspaceId: r.id })) >= LIMITS.wells) throw new WorkspaceError(`A workspace holds up to ${LIMITS.wells} wells.`);
  const { insertedId } = await c.wells.insertOne({ workspaceId: r.id, ...meta, data, size, createdBy: user._id, updatedBy: user._id, updatedByName: user.name, createdAt: now, updatedAt: now });
  await log(r.id, user, `shared the well ${name}`);
  return insertedId.toHexString();
}

export async function setWellStatus(user: UserDoc, workspaceId: string, wellId: string, status: unknown) {
  const r = await need(user, workspaceId);
  const id = toObjectId(wellId);
  if (!id || !isWellStatus(status)) throw new WorkspaceError("Unknown well or status.");
  const c = await cols();
  const w = await c.wells.findOneAndUpdate({ _id: id, workspaceId: r.id }, { $set: { status, updatedBy: user._id, updatedByName: user.name, updatedAt: new Date() } });
  if (w) await log(r.id, user, `marked ${w.name} as ${status}`);
}

export async function deleteWell(user: UserDoc, workspaceId: string, wellId: string) {
  const r = await need(user, workspaceId);
  const id = toObjectId(wellId);
  if (!id) return;
  const c = await cols();
  const w = await c.wells.findOne({ _id: id, workspaceId: r.id }, { projection: { name: 1, createdBy: 1 } });
  if (!w) return;
  if (!canManage(r.role) && !w.createdBy.equals(user._id)) throw new WorkspaceError("Only the person who shared a well, or an admin, can remove it.");
  await c.wells.deleteOne({ _id: id });
  await log(r.id, user, `removed the well ${w.name}`);
}

/* ------------------------------------------------------------------ */
/* Activity                                                            */
/* ------------------------------------------------------------------ */

export type ActivityView = { at: string; userName: string; text: string };

export async function listActivity(user: UserDoc, workspaceId: string, limit = 80): Promise<ActivityView[]> {
  const r = await need(user, workspaceId);
  const list = await (await cols()).activity.find({ workspaceId: r.id }).sort({ at: -1 }).limit(limit).toArray();
  return list.map((a) => ({ at: a.at.toISOString(), userName: a.userName, text: a.text }));
}

/* ------------------------------------------------------------------ */
/* Training results                                                    */
/* ------------------------------------------------------------------ */

/** Store a training result or a Field Life session. Any member may send their own. */
export async function saveResult(user: UserDoc, workspaceId: string, raw: unknown) {
  const r = await need(user, workspaceId);
  const res = sanitizeResult(raw);
  if (!res) throw new WorkspaceError("That result could not be read.");
  const c = await cols();
  const recent = await c.results.countDocuments({ workspaceId: r.id, userId: user._id, at: { $gt: new Date(Date.now() - 3600_000) } });
  if (recent >= RESULT_LIMITS.perHour) throw new WorkspaceError("Too many results in the last hour. Try again later.");
  const { insertedId } = await c.results.insertOne({ ...res, workspaceId: r.id, userId: user._id, userName: user.name, at: new Date() });
  await log(r.id, user, activityText(res));
  return insertedId.toHexString();
}

/** Owners and admins see everyone's results; members see their own. */
export async function listResults(user: UserDoc, workspaceId: string): Promise<{ all: boolean; results: ResultView[] }> {
  const r = await need(user, workspaceId);
  const all = canManage(r.role);
  const list = await (await cols()).results
    .find(all ? { workspaceId: r.id } : { workspaceId: r.id, userId: user._id })
    .sort({ at: -1 })
    .limit(RESULT_LIMITS.list)
    .toArray();
  return {
    all,
    results: list.map((d) => ({
      id: d._id.toHexString(),
      at: d.at.toISOString(),
      userId: d.userId.toHexString(),
      userName: d.userName,
      you: d.userId.equals(user._id),
      scenario: d.scenario,
      score: d.score,
      passed: d.passed,
      seconds: d.seconds,
      summary: d.summary,
      parts: d.parts ?? [],
      faults: d.faults ?? [],
    })),
  };
}

/**
 * Everything for a training record: results in a date range (all of them, not just the latest
 * 400) and the people, with email addresses for owners and admins. Members get their own only.
 */
export async function exportResults(user: UserDoc, workspaceId: string, range: { from: Date | null; to: Date | null }) {
  const r = await need(user, workspaceId);
  const all = canManage(r.role);
  const c = await cols();
  const at: Record<string, Date> = {};
  if (range.from) at.$gte = range.from;
  if (range.to) at.$lte = range.to;
  const filter = { workspaceId: r.id, ...(all ? {} : { userId: user._id }), ...(range.from || range.to ? { at } : {}) };
  const [ws, list, members] = await Promise.all([
    c.ws.findOne({ _id: r.id }, { projection: { name: 1 } }),
    c.results.find(filter).sort({ at: -1 }).limit(20_000).toArray(),
    listMembers(user, workspaceId),
  ]);
  const people = (all ? members : members.filter((m) => m.you)).map((m) => ({ userId: m.userId, name: m.name, email: m.email }));
  const results: ResultView[] = list.map((d) => ({
    id: d._id.toHexString(),
    at: d.at.toISOString(),
    userId: d.userId.toHexString(),
    userName: d.userName,
    you: d.userId.equals(user._id),
    scenario: d.scenario,
    score: d.score,
    passed: d.passed,
    seconds: d.seconds,
    summary: d.summary,
    parts: d.parts ?? [],
    faults: d.faults ?? [],
  }));
  return { all, name: ws?.name ?? "Workspace", results, people };
}
