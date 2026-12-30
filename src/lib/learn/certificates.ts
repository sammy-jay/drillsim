import "server-only";
import { randomBytes } from "crypto";
import { MongoServerError, type ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { EXAM_PASS, PATHS } from "./catalog";
import { LEARN_KEY, sanitizeLearn } from "./state";

/*
 * Certificates of completion that anyone can check. A certificate is issued by the server from
 * the exam results saved to the account, under the account's name, with a random ID. The public
 * page /verify/<id> shows who it was issued to, for which path and when.
 *
 *   certificates { _id: "DS-XXXX-XXXX-XXXX", userId, name, pathId, pathTitle, courses, completedAt, issuedAt, updatedAt }
 */

export type CertificateDoc = {
  _id: string;
  userId: ObjectId;
  name: string;
  pathId: string;
  pathTitle: string;
  courses: string[];
  /** Date of the last exam passed in the path (YYYY-MM-DD). */
  completedAt: string;
  issuedAt: Date;
  updatedAt: Date;
  /** Withdrawn by DrillSim staff: the check page says so, and it is not issued again. */
  revokedAt?: Date | null;
  revokedReason?: string | null;
};

export type CertificateView = {
  code: string;
  name: string;
  pathId: string;
  pathTitle: string;
  courses: string[];
  completedAt: string;
  issuedAt: string;
  /** When it was withdrawn, or null. */
  revokedAt: string | null;
};

// Crockford base32: no I, L, O or U, so IDs read aloud or retyped don't get mixed up.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newCode() {
  const b = randomBytes(12);
  const s = Array.from(b, (x) => ALPHABET[x % 32]).join("");
  return `DS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

/** Accepts an ID typed with spaces, lower case, or the look-alike letters O/I/L. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.toUpperCase().replace(/[\s-]/g, "");
  if (s.startsWith("DS")) s = s.slice(2);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (!new RegExp(`^[${ALPHABET}]{12}$`).test(s)) return null;
  return `DS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

const view = (d: CertificateDoc): CertificateView => ({
  code: d._id,
  name: d.name,
  pathId: d.pathId,
  pathTitle: d.pathTitle,
  courses: d.courses,
  completedAt: d.completedAt,
  issuedAt: d.issuedAt.toISOString(),
  revokedAt: d.revokedAt ? d.revokedAt.toISOString() : null,
});

async function col() {
  return (await getDb()).collection<CertificateDoc>("certificates");
}

/** Paths whose every course exam the account has passed, from its saved progress. */
async function completedPaths(userId: ObjectId) {
  const doc = await (await getDb()).collection<{ value: unknown }>("userData").findOne({ userId, key: LEARN_KEY });
  const learn = sanitizeLearn(doc?.value);
  return PATHS.flatMap((p) => {
    const exams = p.courses.map((c) => learn.exams[c.id]);
    if (!exams.every((e) => e && e.best >= EXAM_PASS)) return [];
    const completedAt = exams.map((e) => e!.at.slice(0, 10)).sort().pop() ?? "";
    return [{ path: p, completedAt }];
  });
}

/**
 * Issues (or refreshes) a certificate for every path the user has completed and returns them all.
 * A refresh keeps the ID and issue date and updates the name, so a corrected name shows when
 * the certificate is checked.
 */
export async function syncCertificates(user: { _id: ObjectId; name: string }): Promise<CertificateView[]> {
  const c = await col();
  const now = new Date();
  for (const { path, completedAt } of await completedPaths(user._id)) {
    const set = { name: user.name, pathTitle: path.title, courses: path.courses.map((x) => x.title), completedAt, updatedAt: now };
    const existing = await c.findOne({ userId: user._id, pathId: path.id }, { projection: { _id: 1 } });
    if (existing) {
      await c.updateOne({ _id: existing._id }, { $set: set });
      continue;
    }
    for (let i = 0; i < 3; i++) {
      try {
        await c.insertOne({ _id: newCode(), userId: user._id, pathId: path.id, issuedAt: now, ...set });
        break;
      } catch (error) {
        // An ID clash (vanishingly rare) retries; a second request issuing the same path wins.
        if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
        if (await c.findOne({ userId: user._id, pathId: path.id })) break;
      }
    }
  }
  return (await c.find({ userId: user._id }).sort({ issuedAt: 1 }).toArray()).map(view);
}

export async function listCertificates(userId: ObjectId) {
  return (await (await col()).find({ userId }).sort({ issuedAt: 1 }).toArray()).map(view);
}

/** Public lookup for the verification page. */
export async function findCertificate(raw: unknown): Promise<CertificateView | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  const d = await (await col()).findOne({ _id: code });
  return d ? view(d) : null;
}

export async function deleteCertificates(userId: ObjectId) {
  await (await col()).deleteMany({ userId });
}
