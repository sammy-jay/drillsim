/*
 * The Field Life project list (see projects.ts). Kept free of browser code so the server can
 * merge two devices' copies: projects are matched by id and the newer copy wins, deletions are
 * remembered for a while so an old copy can't bring a project back, and personal bests keep
 * the better result.
 */

import { ENVS, STAGES, type Env, type FieldState } from "./model";
import { readRecords, type FieldRecord, type FieldSave } from "./save";

export const FIELD_INDEX_KEY = "drillsim.field.v2";
/** How long a deletion is remembered for merging. */
const TOMBSTONE_DAYS = 90;

export type ProjectMeta = {
  id: string;
  name: string;
  env: Env;
  createdAt: string;
  updatedAt: string;
  /** Summary of the live campaign, for the project list without loading it. */
  started: boolean;
  stage: FieldState["stage"];
  stageIndex: number;
  day: number;
  cost: number;
  wells: number;
  ended: boolean;
  letter?: string;
  score?: number;
  /** Real seconds spent in the project. */
  playSec: number;
};

export type FieldIndex = {
  v: 2;
  projects: ProjectMeta[];
  records: FieldSave["records"];
  /** Deleted project ids and when, so merging another device's older copy doesn't revive them. */
  deleted: Record<string, string>;
  /** Project opened most recently. */
  last: string | null;
};

export const EMPTY_INDEX: FieldIndex = { v: 2, projects: [], records: {}, deleted: {}, last: null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isEnv = (v: unknown): v is Env => typeof v === "string" && v in ENVS;

function readMeta(raw: unknown): ProjectMeta | null {
  if (!isObj(raw) || typeof raw.id !== "string" || !/^[a-z0-9]{6,24}$/.test(raw.id) || !isEnv(raw.env)) return null;
  const stage = STAGES.find((x) => x.id === raw.stage) ?? STAGES[0];
  const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
  return {
    id: raw.id,
    name: str(raw.name, "Untitled project").slice(0, 60),
    env: raw.env,
    createdAt: str(raw.createdAt, new Date(0).toISOString()),
    updatedAt: str(raw.updatedAt, new Date(0).toISOString()),
    started: raw.started === true,
    stage: stage.id,
    stageIndex: STAGES.indexOf(stage),
    day: num(raw.day),
    cost: num(raw.cost),
    wells: num(raw.wells),
    ended: raw.ended === true,
    ...(typeof raw.letter === "string" ? { letter: raw.letter } : {}),
    ...(typeof raw.score === "number" ? { score: raw.score } : {}),
    playSec: num(raw.playSec),
  };
}

export function readIndex(raw: unknown): FieldIndex {
  if (!isObj(raw)) return EMPTY_INDEX;
  const projects = Array.isArray(raw.projects) ? raw.projects.map(readMeta).filter((p): p is ProjectMeta => p !== null) : [];
  const deleted: Record<string, string> = {};
  if (isObj(raw.deleted)) for (const [k, v] of Object.entries(raw.deleted)) if (typeof v === "string") deleted[k] = v;
  return {
    v: 2,
    projects,
    records: readRecords(raw),
    deleted,
    last: typeof raw.last === "string" && projects.some((p) => p.id === raw.last) ? raw.last : null,
  };
}

/** Combine two copies of the project list (`a` is the newer copy, e.g. the one being saved). */
export function mergeIndex(a: FieldIndex, b: FieldIndex): FieldIndex {
  const cutoff = new Date(Date.now() - TOMBSTONE_DAYS * 86400_000).toISOString();
  const deleted: Record<string, string> = {};
  for (const src of [b.deleted, a.deleted])
    for (const [id, at] of Object.entries(src)) if (at > cutoff && (!deleted[id] || at > deleted[id])) deleted[id] = at;

  const byId = new Map<string, ProjectMeta>();
  for (const p of [...b.projects, ...a.projects]) {
    const prev = byId.get(p.id);
    if (!prev || p.updatedAt >= prev.updatedAt) byId.set(p.id, prev ? { ...p, playSec: Math.max(p.playSec, prev.playSec) } : p);
  }
  // A project saved after it was deleted (on another device) is kept.
  const projects = [...byId.values()].filter((p) => !deleted[p.id] || p.updatedAt > deleted[p.id]);

  const records: FieldSave["records"] = { ...b.records };
  for (const [env, r] of Object.entries(a.records) as [Env, FieldRecord][]) {
    const o = records[env];
    records[env] = !o ? r : { ...(r.score >= o.score ? r : o), runs: Math.max(r.runs, o.runs) };
  }
  const last = a.last && projects.some((p) => p.id === a.last) ? a.last : b.last && projects.some((p) => p.id === b.last) ? b.last : null;
  return { v: 2, projects, records, deleted, last };
}
