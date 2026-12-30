import "server-only";
import { ObjectId, type Collection } from "mongodb";
import { getDb } from "@/lib/mongodb";
import type { PlanId } from "@/lib/billing/plans";
import type { SessionUser, SubscriptionRecord } from "./types";

export type UserDoc = {
  _id: ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  country: string | null;
  /** Bumped on password change or "sign out everywhere" to invalidate existing sessions. */
  sessionVersion: number;
  /** When the user confirmed their address through the emailed link. Missing on older accounts. */
  emailVerifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  subscription?: SubscriptionRecord | null;
  stripeCustomerId?: string;
  paystackCustomerCode?: string;
  /** Complimentary Pro granted by DrillSim staff (pilots, reviewers, partners). */
  proGrant?: { until: Date; reason: string; by: string; at: Date } | null;
  /** Suspended by DrillSim staff: can't sign in, and existing sessions stop working. */
  suspendedAt?: Date | null;
  suspendReason?: string | null;
  /** Last request made while signed in, updated at most every few minutes. */
  lastSeenAt?: Date | null;
};

export async function usersCollection(): Promise<Collection<UserDoc>> {
  return (await getDb()).collection<UserDoc>("users");
}

/**
 * EMAIL_VERIFICATION=off treats every account as confirmed, for running the site before email
 * delivery works. Read at request time, so a restart is enough. Turn it back on before launch.
 */
export const emailVerificationRequired = () => (process.env.EMAIL_VERIFICATION ?? "").trim().toLowerCase() !== "off";

/** Has the person actually opened a confirmation (or reset) link? Ignores EMAIL_VERIFICATION. */
export const hasConfirmedEmail = (doc: Pick<UserDoc, "emailVerifiedAt">) => Boolean(doc.emailVerifiedAt);

/** Counts as confirmed for the app's checks: confirmed, or verification is switched off. */
export const isVerified = (doc: Pick<UserDoc, "emailVerifiedAt">) => !emailVerificationRequired() || hasConfirmedEmail(doc);

export const isSuspended = (doc: Pick<UserDoc, "suspendedAt">) => Boolean(doc.suspendedAt);

export const SUSPENDED = "This account has been suspended. If you think this is a mistake, contact us through the contact page.";

/** Complimentary Pro still running. */
export const hasProGrant = (doc: Pick<UserDoc, "proGrant">, now = Date.now()) => Boolean(doc.proGrant && doc.proGrant.until.getTime() > now);

export const VERIFY_FIRST = "Confirm your email address first. Use the link we emailed you, or send a new one from the banner at the top of the page.";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function toObjectId(id: string) {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

export async function findUserById(id: string) {
  const _id = toObjectId(id);
  if (!_id) return null;
  return (await usersCollection()).findOne({ _id });
}

export async function findUserByEmail(email: string) {
  return (await usersCollection()).findOne({ email: normalizeEmail(email) });
}

/** Grace period so a late renewal webhook doesn't lock out a paying user. */
const GRACE_MS = 2 * 24 * 60 * 60 * 1000;

export function planOf(sub: SubscriptionRecord | null | undefined, now = Date.now()): PlanId {
  if (!sub) return "free";
  const inPeriod = !sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() + GRACE_MS > now;
  if ((sub.status === "active" || sub.status === "trialing") && inPeriod) return "pro";
  // Cancelled at period end, or a failed renewal still inside the paid period.
  if ((sub.status === "canceled" || sub.status === "past_due") && sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now) return "pro";
  return "free";
}

export function toSessionUser(doc: UserDoc): SessionUser {
  const sub = doc.subscription ?? null;
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    email: doc.email,
    country: doc.country,
    emailVerified: isVerified(doc),
    plan: planOf(sub) === "pro" || hasProGrant(doc) ? "pro" : "free",
    team: null,
    subscription: sub
      ? {
          provider: sub.provider,
          status: sub.status,
          interval: sub.interval,
          currentPeriodEnd: sub.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        }
      : null,
  };
}
