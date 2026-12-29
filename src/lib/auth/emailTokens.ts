import "server-only";
import { createHash, randomBytes } from "crypto";
import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";

/*
 * One-time tokens sent by email: confirming an address and resetting a password.
 * Only a hash is stored, a new token replaces the user's older ones of the same kind,
 * and expired tokens are removed by a TTL index.
 *
 *   emailTokens { _id: sha256(token), userId, kind, createdAt, expiresAt }
 */

export type TokenKind = "verify" | "reset";

const TTL_MIN: Record<TokenKind, number> = { verify: 48 * 60, reset: 60 };

type TokenDoc = { _id: string; userId: ObjectId; kind: TokenKind; createdAt: Date; expiresAt: Date };

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function col() {
  return (await getDb()).collection<TokenDoc>("emailTokens");
}

const wellFormed = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{30,60}$/.test(t);

export async function createEmailToken(userId: ObjectId, kind: TokenKind) {
  const token = randomBytes(32).toString("base64url");
  const c = await col();
  await c.deleteMany({ userId, kind });
  const now = new Date();
  await c.insertOne({ _id: hash(token), userId, kind, createdAt: now, expiresAt: new Date(now.getTime() + TTL_MIN[kind] * 60_000) });
  return token;
}

/** Looks a token up without using it (to show "this link has expired" before the form). */
export async function peekEmailToken(token: unknown, kind: TokenKind) {
  if (!wellFormed(token)) return null;
  return (await col()).findOne({ _id: hash(token), kind, expiresAt: { $gt: new Date() } });
}

/** Uses a token: returns it once and deletes it. */
export async function consumeEmailToken(token: unknown, kind: TokenKind) {
  if (!wellFormed(token)) return null;
  return (await col()).findOneAndDelete({ _id: hash(token), kind, expiresAt: { $gt: new Date() } });
}

export async function deleteEmailTokens(userId: ObjectId, kind?: TokenKind) {
  await (await col()).deleteMany(kind ? { userId, kind } : { userId });
}
