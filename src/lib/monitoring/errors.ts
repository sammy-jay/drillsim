import "server-only";
import { createHash } from "crypto";
import { getDb } from "@/lib/mongodb";

/*
 * A small error log in MongoDB, so problems in production are visible without a paid service.
 * Repeats of the same error are counted on one entry; entries go after 30 days quiet.
 * No request bodies, query strings or user details are stored.
 *
 *   errorLog { _id: fingerprint, source, kind, path, message, stack, digest, count, firstAt, lastAt }
 *
 * Read it with `npm run errors`.
 */

export type ErrorReport = {
  source: "server" | "client";
  /** render / route / action / proxy on the server; window / boundary in the browser. */
  kind: string;
  path: string;
  message: string;
  stack?: string;
  digest?: string;
};

/** Path without its query string or hash, which can carry tokens. */
export const cleanPath = (p: string) => p.split(/[?#]/)[0].slice(0, 200);

export async function recordError(e: ErrorReport) {
  const path = cleanPath(e.path || "");
  const message = (e.message || "Unknown error").replace(/\s+/g, " ").slice(0, 500);
  // Ids and numbers in paths and messages would split one bug into many entries.
  const shape = (s: string) => s.replace(/[0-9a-f]{24}/gi, ":id").replace(/\d+/g, "#");
  const _id = createHash("sha256").update(`${e.source}|${e.kind}|${shape(path)}|${shape(message)}`).digest("hex").slice(0, 32);
  const now = new Date();
  try {
    await (await getDb()).collection<{ _id: string }>("errorLog").updateOne(
      { _id },
      {
        $set: { lastAt: now, path, message, stack: (e.stack ?? "").slice(0, 3000), digest: e.digest ?? null },
        $setOnInsert: { source: e.source, kind: e.kind, firstAt: now },
        $inc: { count: 1 },
      },
      { upsert: true },
    );
  } catch {
    // Logging must never take a request down with it.
  }
}
