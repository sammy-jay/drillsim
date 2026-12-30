import "server-only";
import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { cancelStripeSubscription, isStripeConfigured } from "@/lib/billing/stripe";
import { disablePaystackSubscription, isPaystackConfigured } from "@/lib/billing/paystack";
import { usersCollection, type UserDoc } from "./users";
import { deleteCertificates, listCertificates } from "@/lib/learn/certificates";

/*
 * Data export and account deletion: the user's rights to a copy of their data and to erasure.
 * Everything keyed to the user is listed here, so a new collection must be added to both.
 */

type Member = { workspaceId: ObjectId; userId: ObjectId; role: string; joinedAt: Date };
type Ws = { _id: ObjectId; name: string; createdAt: Date };

async function cols() {
  const db = await getDb();
  return {
    userData: db.collection<{ userId: ObjectId; key: string; value: unknown; updatedAt: Date }>("userData"),
    members: db.collection<Member>("workspaceMembers"),
    ws: db.collection<Ws>("workspaces"),
    wells: db.collection<{ workspaceId: ObjectId; name: string; createdBy: ObjectId; updatedBy: ObjectId; updatedByName: string; createdAt: Date }>("workspaceWells"),
    activity: db.collection<{ workspaceId: ObjectId; at: Date; userId: ObjectId; userName: string; text: string }>("workspaceActivity"),
    results: db.collection<{ workspaceId: ObjectId; userId: ObjectId; at: Date; [k: string]: unknown }>("workspaceResults"),
    invites: db.collection<{ workspaceId: ObjectId; createdBy: ObjectId }>("workspaceInvites"),
    tokens: db.collection<{ userId: ObjectId }>("emailTokens"),
    attempts: db.collection<{ _id: string }>("loginAttempts"),
    contact: db.collection<{ email: string }>("contactRequests"),
  };
}

/** Everything DrillSim holds about the user, as one JSON-ready object. */
export async function exportAccount(user: UserDoc) {
  const c = await cols();
  const [data, memberships, results, activity, wells, certificates] = await Promise.all([
    c.userData.find({ userId: user._id }).toArray(),
    c.members.find({ userId: user._id }).toArray(),
    c.results.find({ userId: user._id }).sort({ at: 1 }).toArray(),
    c.activity.find({ userId: user._id }).sort({ at: 1 }).toArray(),
    c.wells.find({ createdBy: user._id }, { projection: { workspaceId: 1, name: 1, createdAt: 1 } }).toArray(),
    listCertificates(user._id),
  ]);
  const wsIds = [...memberships, ...results, ...activity, ...wells].map((x) => x.workspaceId);
  const names = new Map((await c.ws.find({ _id: { $in: wsIds } }, { projection: { name: 1 } }).toArray()).map((w) => [w._id.toHexString(), w.name]));
  const wsName = (id: ObjectId) => names.get(id.toHexString()) ?? "Workspace you have left";
  const sub = user.subscription;
  return {
    exportedAt: new Date().toISOString(),
    format: "DrillSim account export, version 1",
    account: {
      id: user._id.toHexString(),
      name: user.name,
      email: user.email,
      country: user.country,
      createdAt: user.createdAt.toISOString(),
      emailConfirmedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    },
    subscription: sub
      ? { provider: sub.provider, status: sub.status, interval: sub.interval, currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null, cancelAtPeriodEnd: sub.cancelAtPeriodEnd }
      : null,
    certificates,
    savedData: Object.fromEntries(data.map((d) => [d.key, { value: d.value, updatedAt: d.updatedAt.toISOString() }])),
    workspaces: memberships.map((m) => ({ workspace: wsName(m.workspaceId), role: m.role, joinedAt: m.joinedAt.toISOString() })),
    trainingResults: results.map((r) => {
      const out: Record<string, unknown> = { ...r };
      for (const k of ["_id", "userId", "workspaceId"]) delete out[k];
      return { workspace: wsName(r.workspaceId), ...out };
    }),
    workspaceActivity: activity.map((a) => ({ workspace: wsName(a.workspaceId), at: a.at.toISOString(), text: `${a.userName} ${a.text}` })),
    wellsCreated: wells.map((w) => ({ workspace: wsName(w.workspaceId), name: w.name, createdAt: w.createdAt.toISOString() })),
  };
}

/** Workspaces the user owns that other people still use. These block deletion. */
export async function sharedOwnedWorkspaces(user: UserDoc): Promise<{ id: string; name: string; others: number }[]> {
  const c = await cols();
  const owned = await c.members.find({ userId: user._id, role: "owner" }).toArray();
  const out: { id: string; name: string; others: number }[] = [];
  for (const m of owned) {
    const others = await c.members.countDocuments({ workspaceId: m.workspaceId, userId: { $ne: user._id } });
    if (!others) continue;
    const ws = await c.ws.findOne({ _id: m.workspaceId }, { projection: { name: 1 } });
    out.push({ id: m.workspaceId.toHexString(), name: ws?.name ?? "Workspace", others });
  }
  return out;
}

/** Cancels a live subscription with its provider. Throws if the provider can't be reached. */
async function cancelSubscription(user: UserDoc) {
  const sub = user.subscription;
  if (!sub?.subscriptionId || sub.status === "canceled") return;
  if (sub.provider === "stripe") {
    if (!isStripeConfigured()) throw new Error("Stripe is not configured.");
    await cancelStripeSubscription(sub.subscriptionId);
  } else if (sub.emailToken) {
    if (!isPaystackConfigured()) throw new Error("Paystack is not configured.");
    await disablePaystackSubscription(sub.subscriptionId, sub.emailToken);
  }
}

/**
 * Deletes the account. Workspaces the user owns alone go with it; shared ones must be dealt with
 * first (see sharedOwnedWorkspaces). Their name on shared activity and wells becomes "Former member".
 */
export async function deleteAccount(user: UserDoc) {
  await cancelSubscription(user);
  const c = await cols();
  const solo = (await c.members.find({ userId: user._id, role: "owner" }).toArray()).map((m) => m.workspaceId);
  for (const id of solo) {
    if (await c.members.countDocuments({ workspaceId: id, userId: { $ne: user._id } })) throw new Error("Owns a shared workspace.");
  }
  if (solo.length) {
    const ws = { workspaceId: { $in: solo } };
    await Promise.all([c.wells.deleteMany(ws), c.invites.deleteMany(ws), c.activity.deleteMany(ws), c.results.deleteMany(ws), c.members.deleteMany(ws)]);
    await c.ws.deleteMany({ _id: { $in: solo } });
  }
  await Promise.all([
    c.userData.deleteMany({ userId: user._id }),
    c.members.deleteMany({ userId: user._id }),
    c.results.deleteMany({ userId: user._id }),
    c.invites.deleteMany({ createdBy: user._id }),
    c.tokens.deleteMany({ userId: user._id }),
    deleteCertificates(user._id),
    c.attempts.deleteOne({ _id: user.email }),
    c.contact.deleteMany({ email: user.email }),
    c.activity.updateMany({ userId: user._id }, { $set: { userName: "Former member" } }),
    c.wells.updateMany({ updatedBy: user._id }, { $set: { updatedByName: "Former member" } }),
  ]);
  await (await usersCollection()).deleteOne({ _id: user._id });
}
