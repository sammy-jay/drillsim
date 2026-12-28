import { getCurrentUserDoc } from "@/lib/auth/dal";
import { getDb } from "@/lib/mongodb";
import { LEARN_KEY, mergeLearn, sanitizeLearn } from "@/lib/learn/state";
import { FIELD_INDEX_KEY, mergeIndex, readIndex } from "@/lib/field/projectIndex";
import { MAX_PROJECT_KEYS, MAX_SYNC_BYTES, PROJECT_KEY_RE, SYNC_KEYS, isEngKey, isProjectKey, isSyncKey, type SyncKey } from "@/lib/sync/keys";
import type { ObjectId } from "mongodb";

/*
 * Per-user storage for progress that the app keeps in the browser.
 *   GET            → every stored key for the signed-in user
 *   PUT / POST     → { items: { [key]: value } }; learning progress is merged, the rest replaced.
 *                    Per-project Field Life keys are created on demand (up to MAX_PROJECT_KEYS);
 *                    sending null for one deletes it.
 * POST exists so the page can flush with `fetch(..., { keepalive: true })` while unloading.
 */

type UserDataDoc = { userId: ObjectId; key: SyncKey; value: unknown; updatedAt: Date };

async function collection() {
  return (await getDb()).collection<UserDataDoc>("userData");
}

export async function GET() {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const docs = await (await collection())
    .find({ userId: user._id, $or: [{ key: { $in: [...SYNC_KEYS] } }, { key: { $regex: PROJECT_KEY_RE.source } }] })
    .toArray();
  const items: Record<string, { value: unknown; updatedAt: string }> = {};
  for (const d of docs) items[d.key] = { value: d.value, updatedAt: d.updatedAt.toISOString() };
  return Response.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

async function save(request: Request) {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const raw = await request.text();
  if (raw.length > MAX_SYNC_BYTES) return Response.json({ error: "Too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  const items = (body as { items?: unknown })?.items;
  if (typeof items !== "object" || items === null) return Response.json({ error: "Missing items" }, { status: 400 });

  const col = await collection();
  const now = new Date();
  const saved: Record<string, unknown> = {};
  let projectKeys: number | null = null;
  for (const [key, incoming] of Object.entries(items)) {
    if (!isSyncKey(key)) continue;
    if (isProjectKey(key)) {
      if (incoming === null) {
        await col.deleteOne({ userId: user._id, key });
        saved[key] = null;
        continue;
      }
      if (typeof incoming !== "object" || Array.isArray(incoming)) continue;
      // New per-project keys only while the account is under its limit.
      if (!(await col.findOne({ userId: user._id, key }, { projection: { _id: 1 } }))) {
        projectKeys ??= await col.countDocuments({ userId: user._id, key: { $regex: PROJECT_KEY_RE.source } });
        if (projectKeys >= MAX_PROJECT_KEYS) continue;
        projectKeys++;
      }
    }
    let value = incoming;
    if (key === LEARN_KEY) {
      // Merge so two devices never overwrite each other's lesson progress.
      const existing = await col.findOne({ userId: user._id, key });
      value = mergeLearn(sanitizeLearn(existing?.value), sanitizeLearn(incoming));
    } else if (key === FIELD_INDEX_KEY) {
      // Merge so projects made on two devices are both kept.
      if (typeof incoming !== "object" || incoming === null || Array.isArray(incoming)) continue;
      const existing = await col.findOne({ userId: user._id, key });
      value = mergeIndex(readIndex(incoming), readIndex(existing?.value));
    } else if (key === "drillsim.ddr.v1" && !Array.isArray(incoming)) {
      continue;
    } else if ((key === "drillsim.field.v1" || isEngKey(key)) && (typeof incoming !== "object" || incoming === null || Array.isArray(incoming))) {
      continue;
    }
    await col.updateOne({ userId: user._id, key }, { $set: { value, updatedAt: now } }, { upsert: true });
    saved[key] = value;
  }
  return Response.json({ items: saved, updatedAt: now.toISOString() });
}

export const PUT = save;
export const POST = save;
