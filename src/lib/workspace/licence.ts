import "server-only";
import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";

/*
 * Team licences: Pro for the members of a company workspace, sold on an invoice rather than
 * through card checkout. DrillSim staff grant one with `npm run licence` after payment; it
 * sits on the workspace document as
 *
 *   licence { seats, until, reference, grantedAt }
 *
 * Seats go to members in the order they joined, so the first `seats` members get Pro and the
 * rest see that the licence is full.
 */

export type Licence = { seats: number; until: Date; reference?: string; grantedAt: Date };

type WsDoc = { _id: ObjectId; name: string; licence?: Licence | null };
type MemberDoc = { _id: ObjectId; workspaceId: ObjectId; userId: ObjectId; joinedAt: Date };

/** Position of a member in their workspace's seat order (0 = first to join). */
async function seatIndex(members: import("mongodb").Collection<MemberDoc>, m: MemberDoc) {
  return members.countDocuments({
    workspaceId: m.workspaceId,
    $or: [{ joinedAt: { $lt: m.joinedAt } }, { joinedAt: m.joinedAt, _id: { $lt: m._id } }],
  });
}

/** The live team licence giving this user Pro, if any (the one that runs longest). */
export async function teamLicenceFor(userId: ObjectId): Promise<{ workspaceId: string; name: string; until: Date } | null> {
  const db = await getDb();
  const members = db.collection<MemberDoc>("workspaceMembers");
  const mine = await members.find({ userId }).toArray();
  if (!mine.length) return null;
  const now = new Date();
  const licensed = await db
    .collection<WsDoc>("workspaces")
    .find({ _id: { $in: mine.map((m) => m.workspaceId) }, "licence.until": { $gt: now } }, { projection: { name: 1, licence: 1 } })
    .sort({ "licence.until": -1 })
    .toArray();
  for (const ws of licensed) {
    const m = mine.find((x) => x.workspaceId.equals(ws._id))!;
    if ((await seatIndex(members, m)) < ws.licence!.seats) return { workspaceId: ws._id.toHexString(), name: ws.name, until: ws.licence!.until };
  }
  return null;
}

/** A workspace's licence and how many of its seats are taken, for the workspace page. */
export async function licenceStatus(workspaceId: ObjectId) {
  const db = await getDb();
  const ws = await db.collection<WsDoc>("workspaces").findOne({ _id: workspaceId }, { projection: { licence: 1 } });
  const members = await db.collection<MemberDoc>("workspaceMembers").countDocuments({ workspaceId });
  const l = ws?.licence ?? null;
  if (!l) return { licence: null, members };
  return { licence: { seats: l.seats, until: l.until.toISOString(), active: l.until > new Date(), used: Math.min(members, l.seats) }, members };
}
