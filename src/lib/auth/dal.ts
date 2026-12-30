import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "@/lib/mongodb";
import { readSession } from "./session";
import { teamLicenceFor } from "@/lib/workspace/licence";
import { findUserById, isSuspended, toSessionUser, usersCollection, type UserDoc } from "./users";
import type { SessionUser } from "./types";

/** How often "last seen" is written: enough for "active this week", without a write per request. */
const SEEN_EVERY_MS = 10 * 60 * 1000;

/*
 * Data Access Layer: the single place that turns the session cookie into a user.
 * Every Server Component, Server Action and Route Handler that needs the user goes
 * through here, so authorisation never relies on the proxy alone.
 */

/** Full user document for the current request, or null. Deduplicated per request. */
export const getCurrentUserDoc = cache(async (): Promise<UserDoc | null> => {
  const session = await readSession();
  if (!session || !isDatabaseConfigured()) return null;
  const doc = await findUserById(session.sub);
  if (!doc || doc.sessionVersion !== session.v || isSuspended(doc)) return null;
  const now = new Date();
  if (!doc.lastSeenAt || now.getTime() - doc.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    doc.lastSeenAt = now;
    void usersCollection()
      .then((c) => c.updateOne({ _id: doc._id }, { $set: { lastSeenAt: now } }))
      .catch(() => {});
  }
  return doc;
});

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const doc = await getCurrentUserDoc();
  if (!doc) return null;
  const user = toSessionUser(doc);
  // A seat on a company's team licence gives Pro too.
  const team = await teamLicenceFor(doc._id).catch((error) => {
    console.error("[licence] lookup failed", error);
    return null;
  });
  if (!team) return user;
  return { ...user, plan: "pro", team: { workspaceId: team.workspaceId, name: team.name, until: team.until.toISOString() } };
});

/**
 * Like getCurrentUser, but sends visitors without a valid session to sign in.
 * Goes through the sign-out route so a stale cookie is cleared first; otherwise the
 * proxy would see the (still well-signed) cookie and bounce /login back here.
 */
export async function requireUser(next = "/dashboard"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/api/auth/signout?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireUserDoc(next = "/dashboard"): Promise<UserDoc> {
  const doc = await getCurrentUserDoc();
  if (!doc) redirect(`/api/auth/signout?next=${encodeURIComponent(next)}`);
  return doc;
}

/** Cookie-only check for public pages that just need "signed in or not". */
export async function hasSession() {
  return (await readSession()) !== null;
}
