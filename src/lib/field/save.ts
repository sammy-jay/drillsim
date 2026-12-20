/*
 * Field Life save slot. One campaign in progress plus a personal best per environment.
 * Stored under FIELD_KEY in the browser store, which account sync pushes to the user's
 * account, so a campaign can be resumed on another device.
 */

import { ENVS, PLANS, STAGES, TASK, drillTotals, initialState, padOf, restoreEventIds, grade, type Env, type FieldState } from "./model";

export const FIELD_KEY = "drillsim.field.v1";
/** Per-browser layout and sound preferences (not synced). */
export const FIELD_UI_KEY = "drillsim.field.ui.v1";

export type FieldRecord = {
  score: number;
  letter: string;
  recovery: number;
  cash: number;
  years: number;
  kicks: number;
  wells?: number;
  at: string;
  runs: number;
};

export type FieldSave = {
  v: 1;
  run: FieldState | null;
  savedAt: string | null;
  records: Partial<Record<Env, FieldRecord>>;
};

export const EMPTY_SAVE: FieldSave = { v: 1, run: null, savedAt: null, records: {} };
/** Raw stored value: validated with readRecords / savedRunInfo / restoreRun before use. */
export const EMPTY_RAW: unknown = null;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isEnv = (v: unknown): v is Env => typeof v === "string" && v in ENVS;

/** Fill a stored object with defaults for anything missing or of the wrong type. */
function fill<T extends object>(base: T, raw: unknown): T {
  if (!isObj(raw)) return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, def] of Object.entries(base)) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof def === "number") out[k] = typeof v === "number" && Number.isFinite(v) ? v : def;
    else if (typeof def === "boolean") out[k] = typeof v === "boolean" ? v : def;
    else if (typeof def === "string") out[k] = typeof v === "string" ? v : def;
    else if (Array.isArray(def)) out[k] = Array.isArray(v) ? v : def;
    else if (def === null) out[k] = v;
    else if (isObj(def)) out[k] = Object.keys(def).length ? fill(def, v) : isObj(v) ? v : def;
  }
  return out as T;
}

/** Rebuild a campaign from stored JSON, or null if it is unusable. */
export function restoreRun(raw: unknown): FieldState | null {
  if (!isObj(raw) || !isEnv(raw.env)) return null;
  const base = initialState(raw.env);
  const s = fill(base, raw);
  s.env = raw.env;
  if (!STAGES.some((x) => x.id === s.stage)) return null;
  if (s.speed !== 1 && s.speed !== 4 && s.speed !== 16) s.speed = 1;
  s.done = isObj(raw.done) ? (Object.fromEntries(Object.keys(raw.done).map((k) => [k, true])) as Record<string, true>) : {};
  const task = raw.task;
  s.task = isObj(task) && typeof task.id === "string" && typeof task.t === "number" && typeof task.dur === "number" && task.id in TASK
      ? { id: task.id, t: task.t, dur: task.dur, ...(typeof task.ok === "boolean" ? { ok: task.ok } : {}) }
      : null;
  if (!(s.drill.plan in PLANS)) s.drill.plan = "vertical";
  if (s.nextPlan && !(s.nextPlan in PLANS)) s.nextPlan = "";
  s.wells = s.wells.filter((w) => isObj(w) && w.plan in PLANS);
  // A fresh view counter makes the camera fly to the saved view.
  s.view = { id: s.view.id, n: 1000 + Math.floor(Math.random() * 1e6) };
  s.paused = true;
  restoreEventIds(s.events);
  return s;
}

export function readRecords(raw: unknown): FieldSave["records"] {
  const records: FieldSave["records"] = {};
  if (isObj(raw) && isObj(raw.records))
    for (const [k, v] of Object.entries(raw.records)) if (isEnv(k) && isObj(v) && typeof v.score === "number") records[k] = v as FieldRecord;
  return records;
}

/** Summary of the stored campaign for the intro screen (without rebuilding it). */
export function savedRunInfo(raw: unknown) {
  if (!isObj(raw) || !isObj(raw.run) || !isEnv(raw.run.env) || raw.run.started !== true) return null;
  const r = raw.run as Partial<FieldState>;
  const stage = STAGES.find((x) => x.id === r.stage);
  if (!stage || r.prod?.ended) return null;
  return {
    env: raw.run.env,
    stage: stage.title,
    stageIndex: STAGES.indexOf(stage),
    day: typeof r.day === "number" ? r.day : 0,
    cost: typeof r.cost === "number" ? r.cost : 0,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : null,
  };
}

/** JSON-ready copy of a running campaign: rounded and trimmed so it syncs quickly. */
export function serializeRun(s: FieldState): FieldState {
  const copy = JSON.parse(JSON.stringify(s)) as FieldState;
  const hist = copy.prod.history;
  const every = Math.ceil(hist.length / 400);
  copy.prod.history = hist
    .filter((_, i) => i % every === 0 || i === hist.length - 1)
    .map((h) => ({ d: Math.round(h.d), o: Math.round(h.o), w: Math.round(h.w), p: Math.round(h.p) }));
  copy.events = copy.events.slice(0, 25);
  copy.paused = false;
  return copy;
}

/** Fold a finished campaign into the personal bests. */
export function recordResult(records: FieldSave["records"], s: FieldState): FieldSave["records"] {
  const g = grade(s);
  const prev = records[s.env];
  const mine: FieldRecord = {
    score: g.score,
    letter: g.letter,
    recovery: s.prod.cumOil / padOf(s).stoiip,
    cash: s.prod.cash,
    years: s.prod.day / 365,
    kicks: drillTotals(s).kicks,
    wells: drillTotals(s).wells,
    at: new Date().toISOString(),
    runs: (prev?.runs ?? 0) + 1,
  };
  if (prev && prev.score > mine.score) return { ...records, [s.env]: { ...prev, runs: mine.runs } };
  return { ...records, [s.env]: mine };
}

export type PanelPos = { x: number; y: number; min?: boolean };
export type FieldUi = {
  panels: Record<string, PanelPos>;
  volume: number;
  muted: boolean;
};
export const DEFAULT_UI: FieldUi = { panels: {}, volume: 0.7, muted: false };
