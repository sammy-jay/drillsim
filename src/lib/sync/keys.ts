import { LEARN_KEY } from "@/lib/learn/state";

/** Browser-store keys that are saved to the signed-in user's account. */
export const SYNC_KEYS = [LEARN_KEY, "drillsim.ddr.v1", "drillsim.plotter.v1", "drillsim.field.v1"] as const;
export type SyncKey = (typeof SYNC_KEYS)[number];

export const isSyncKey = (key: unknown): key is SyncKey => typeof key === "string" && (SYNC_KEYS as readonly string[]).includes(key);

/** Largest accepted request body for a sync push. */
export const MAX_SYNC_BYTES = 512 * 1024;

/** Local bookkeeping for sync: which account owns this browser's data and what is unsaved. */
export const SYNC_META_KEY = "drillsim.sync.v1";
