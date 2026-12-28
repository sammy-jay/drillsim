import { LEARN_KEY } from "@/lib/learn/state";

/** Engineering tools whose inputs are saved (one object of inputs per tool). */
export const ENG_TOOLS = ["hydraulics", "trajectory", "well-plot", "torque-drag", "casing", "pore-pressure", "cementing"] as const;
export type EngTool = (typeof ENG_TOOLS)[number];
export const engKey = <T extends EngTool>(tool: T) => `drillsim.eng.${tool}.v1` as const;
type EngKey = ReturnType<typeof engKey<EngTool>>;
export const ENG_KEYS = ENG_TOOLS.map(engKey) as EngKey[];
export const isEngKey = (key: string) => (ENG_KEYS as string[]).includes(key);

/** Browser-store keys that are saved to the signed-in user's account. */
export const SYNC_KEYS = [LEARN_KEY, "drillsim.ddr.v1", "drillsim.plotter.v1", "drillsim.field.v1", "drillsim.field.v2", ...ENG_KEYS] as const;
export type FixedSyncKey = (typeof SYNC_KEYS)[number];

/** Keys made at run time: one campaign and one history per Field Life project. */
export const PROJECT_KEY_RE = /^drillsim\.field\.[ph]\.[a-z0-9]{6,24}$/;
/** Most per-project keys kept for one account (two per project). */
export const MAX_PROJECT_KEYS = 120;

export type SyncKey = FixedSyncKey | `drillsim.field.${"p" | "h"}.${string}`;

export const isProjectKey = (key: unknown): key is SyncKey => typeof key === "string" && PROJECT_KEY_RE.test(key);
export const isSyncKey = (key: unknown): key is SyncKey =>
  typeof key === "string" && ((SYNC_KEYS as readonly string[]).includes(key) || PROJECT_KEY_RE.test(key));

/** Largest accepted request body for a sync push. */
export const MAX_SYNC_BYTES = 512 * 1024;

/** Local bookkeeping for sync: which account owns this browser's data and what is unsaved. */
export const SYNC_META_KEY = "drillsim.sync.v1";
