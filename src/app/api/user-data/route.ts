import { getCurrentUserDoc } from "@/lib/auth/dal";
import { getDb } from "@/lib/mongodb";
import { LEARN_KEY, mergeLearn, sanitizeLearn } from "@/lib/learn/state";
import { MAX_SYNC_BYTES, SYNC_KEYS, isSyncKey, type SyncKey } from "@/lib/sync/keys";
import type { ObjectId } from "mongodb";

/*
 * Per-user storage for progress that the app keeps in the browser.
 *   GET            → every stored key for the signed-in user
 *   PUT / POST     → { items: { [key]: value } }; learning progress is merged, the rest replaced.
 * POST exists so the page can flush with `fetch(..., { keepalive: true })` while unloading.
 */

type UserDataDoc = { userId: ObjectId; key: SyncKey; value: unknown; updatedAt: Date };

async function collection() {
  return (await getDb()).collection<UserDataDoc>("userData");
}

export async function GET() {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const docs = await (await collection()).find({ userId: user._id, key: { $in: [...SYNC_KEYS] } }).toArray();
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
  for (const [key, incoming] of Object.entries(items)) {
    if (!isSyncKey(key)) continue;
    let value = incoming;
    if (key === LEARN_KEY) {
      // Merge so two devices never overwrite each other's lesson progress.
      const existing = await col.findOne({ userId: user._id, key });
      value = mergeLearn(sanitizeLearn(existing?.value), sanitizeLearn(incoming));
    } else if (key === "drillsim.ddr.v1" && !Array.isArray(incoming)) {
      continue;
    } else if (key === "drillsim.field.v1" && (typeof incoming !== "object" || incoming === null || Array.isArray(incoming))) {
      continue;
    }
    await col.updateOne({ userId: user._id, key }, { $set: { value, updatedAt: now } }, { upsert: true });
    saved[key] = value;
  }
  return Response.json({ items: saved, updatedAt: now.toISOString() });
}

export const PUT = save;
export const POST = save;
