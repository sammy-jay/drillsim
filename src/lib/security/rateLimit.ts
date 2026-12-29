import "server-only";
import { createHash } from "crypto";
import { MongoServerError } from "mongodb";
import { headers } from "next/headers";
import { getDb } from "@/lib/mongodb";

/*
 * Fixed-window rate limits kept in MongoDB, so they hold across server instances.
 * Keys are hashed before they are stored: no raw IP address or email is kept.
 *
 *   rateLimits { _id: sha256(key), count, expiresAt }   (TTL index on expiresAt)
 */

type Bucket = { _id: string; count: number; expiresAt: Date };

export type Limit = { ok: true } | { ok: false; retryMinutes: number };

/** Counts one attempt against `key` and says whether it is still within `max` per `windowMin` minutes. */
export async function hit(key: string, max: number, windowMin: number): Promise<Limit> {
  const col = (await getDb()).collection<Bucket>("rateLimits");
  const _id = createHash("sha256").update(key).digest("hex");
  const now = new Date();
  // TTL cleanup runs about once a minute, so drop a finished window here.
  await col.deleteOne({ _id, expiresAt: { $lte: now } });
  let doc: Bucket | null = null;
  for (let i = 0; i < 2 && !doc; i++) {
    try {
      doc = await col.findOneAndUpdate(
        { _id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + windowMin * 60_000) } },
        { upsert: true, returnDocument: "after" },
      );
    } catch (error) {
      // Two first attempts raced to create the bucket; the retry increments the winner's.
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    }
  }
  if (!doc || doc.count <= max) return { ok: true };
  return { ok: false, retryMinutes: Math.max(1, Math.ceil((doc.expiresAt.getTime() - now.getTime()) / 60_000)) };
}

/** Checks several limits and stops at the first one exceeded. */
export async function hitAll(rules: [key: string, max: number, windowMin: number][]): Promise<Limit> {
  for (const [key, max, windowMin] of rules) {
    const r = await hit(key, max, windowMin);
    if (!r.ok) return r;
  }
  return { ok: true };
}

/** The caller's IP address as the hosting proxy reports it, or "unknown". */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

export const tooMany = (r: Extract<Limit, { ok: false }>) =>
  `Too many attempts. Please try again in ${r.retryMinutes} minute${r.retryMinutes === 1 ? "" : "s"}.`;
