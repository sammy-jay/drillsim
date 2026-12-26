"use client";

import { useEffect } from "react";
import { onStoreWrite, readStore, removeStore, storeKeys, writeStore } from "@/lib/localStore";
import { LEARN_KEY, mergeLearn, sanitizeLearn } from "@/lib/learn/state";
import { FIELD_INDEX_KEY, mergeIndex, readIndex } from "@/lib/field/projectIndex";
import { MAX_SYNC_BYTES, PROJECT_KEY_RE, SYNC_KEYS, SYNC_META_KEY, isProjectKey, isSyncKey, type SyncKey } from "@/lib/sync/keys";

/*
 * Keeps the browser's saved progress (lessons, reports, plotter data, Field Life) in step with the
 * signed-in account. Local storage stays the working copy so the app is instant and works
 * offline; this component pulls the account copy on load and pushes local changes back.
 *
 *  - Data left by a different account is cleared before the new account's data is loaded.
 *  - Keys changed locally but not yet saved are tracked in SYNC_META_KEY ("dirty") so an
 *    unsaved change survives a reload and wins over the older account copy.
 *  - Learning progress and the Field Life project list are merged (never lost); other keys are
 *    last-write-wins.
 *  - Field Life projects each have their own keys, made at run time; a deleted project's keys
 *    hold null until the deletion is saved, and keys the account no longer has are dropped.
 */

/** Every synced key this browser holds: the fixed ones and the per-project ones. */
const localKeys = (): SyncKey[] => [...SYNC_KEYS, ...(storeKeys(PROJECT_KEY_RE) as SyncKey[])];

/** Requests stay under the server's limit: big pushes go out in several. */
const BATCH_BYTES = Math.floor(MAX_SYNC_BYTES * 0.8);

type Meta = { owner: string | null; dirty: SyncKey[] };

const PUSH_DELAY_MS = 1500;
const RETRY_DELAY_MS = 15_000;
const KEEPALIVE_LIMIT = 60 * 1024;

function readMeta(): Meta {
  const raw = readStore(SYNC_META_KEY) as Partial<Meta> | undefined;
  return { owner: typeof raw?.owner === "string" ? raw.owner : null, dirty: (raw?.dirty ?? []).filter(isSyncKey) };
}

function writeMeta(meta: Meta) {
  writeStore(SYNC_META_KEY, meta, "sync");
}

export function UserDataSync({ userId, userName }: { userId: string; userName: string }) {
  useEffect(() => {
    let disposed = false;
    let ready = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const meta = readMeta();
    if (meta.owner && meta.owner !== userId) {
      // Another account used this browser: its data must not leak into this account.
      for (const key of localKeys()) removeStore(key);
      meta.dirty = [];
    } else if (!meta.owner) {
      // Progress saved before signing in for the first time is adopted by this account.
      meta.dirty = localKeys().filter((k) => readStore(k) !== undefined);
    }
    meta.owner = userId;
    writeMeta(meta);

    const dirty = new Set<SyncKey>(meta.dirty);
    const inflight = new Set<SyncKey>();
    const persistDirty = () => writeMeta({ owner: userId, dirty: [...new Set([...dirty, ...inflight])] });

    const payload = (keys: Iterable<SyncKey>) => {
      const items: Record<string, unknown> = {};
      for (const key of keys) {
        const value = readStore(key);
        if (value !== undefined) items[key] = value;
      }
      return items;
    };

    /** Split keys into request bodies under the size limit (a single oversized value goes alone). */
    const batches = (keys: SyncKey[]) => {
      const out: SyncKey[][] = [];
      let cur: SyncKey[] = [];
      let size = 0;
      for (const k of keys) {
        const n = JSON.stringify(readStore(k) ?? null).length + k.length + 8;
        if (cur.length && size + n > BATCH_BYTES) {
          out.push(cur);
          cur = [];
          size = 0;
        }
        cur.push(k);
        size += n;
      }
      if (cur.length) out.push(cur);
      return out;
    };

    const push = async () => {
      timer = undefined;
      if (disposed || dirty.size === 0) return;
      const keys = [...dirty];
      dirty.clear();
      keys.forEach((k) => inflight.add(k));
      let failed = false;
      for (const batch of batches(keys)) {
        try {
          if (failed) throw new Error("skipped");
          const res = await fetch("/api/user-data", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: payload(batch) }),
          });
          if (!res.ok) throw new Error(String(res.status));
          const { items } = (await res.json()) as { items: Record<string, unknown> };
          // Adopt the merged learning state unless it changed again while saving.
          if (!disposed && items[LEARN_KEY] && !dirty.has(LEARN_KEY)) writeStore(LEARN_KEY, items[LEARN_KEY], "sync");
          // Same for the merged Field Life project list.
          if (!disposed && items[FIELD_INDEX_KEY] && !dirty.has(FIELD_INDEX_KEY)) writeStore(FIELD_INDEX_KEY, items[FIELD_INDEX_KEY], "sync");
          batch.forEach((k) => inflight.delete(k));
        } catch {
          failed = true;
          batch.forEach((k) => {
            inflight.delete(k);
            dirty.add(k);
          });
        }
      }
      if (failed && !disposed) timer = setTimeout(push, RETRY_DELAY_MS);
      persistDirty();
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(push, PUSH_DELAY_MS);
    };

    const stopListening = onStoreWrite((key, origin) => {
      if (origin === "sync" || !isSyncKey(key)) return;
      dirty.add(key);
      persistDirty();
      if (ready) schedule();
    });

    const flush = () => {
      if (!ready || (dirty.size === 0 && inflight.size === 0)) return;
      const body = JSON.stringify({ items: payload(new Set([...dirty, ...inflight])) });
      fetch("/api/user-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: body.length < KEEPALIVE_LIMIT,
      }).catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);

    (async () => {
      try {
        const res = await fetch("/api/user-data", { cache: "no-store" });
        if (!res.ok) return;
        const { items } = (await res.json()) as { items: Record<string, { value: unknown } | undefined> };
        if (disposed) return;
        const remoteKeys = Object.keys(items).filter(isSyncKey);
        for (const key of new Set<SyncKey>([...SYNC_KEYS, ...remoteKeys])) {
          const remote = items[key]?.value;
          if (dirty.has(key)) {
            if (key === LEARN_KEY) writeStore(key, mergeLearn(sanitizeLearn(remote), sanitizeLearn(readStore(key))), "sync");
            else if (key === FIELD_INDEX_KEY) writeStore(key, mergeIndex(readIndex(readStore(key)), readIndex(remote)), "sync");
            // Other keys: the unsaved local copy wins and is pushed below.
          } else if (remote !== undefined) {
            writeStore(key, remote, "sync");
          }
        }
        // Projects deleted on another device (and saved deletions here) leave nothing behind.
        for (const key of storeKeys(PROJECT_KEY_RE)) {
          if (isProjectKey(key) && !dirty.has(key) && !(key in items)) removeStore(key);
        }
      } catch {
        /* offline: keep working locally, push later */
      } finally {
        if (!disposed) {
          ready = true;
          const learn = sanitizeLearn(readStore(LEARN_KEY));
          if (!learn.name && userName) writeStore(LEARN_KEY, { ...learn, name: userName }, "user");
          if (dirty.size) schedule();
        }
      }
    })();

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      flush();
      stopListening();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId, userName]);

  return null;
}
