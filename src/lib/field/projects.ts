/*
 * Field Life projects: any number of campaigns side by side, each resumable, with a history of
 * snapshots and an activity log so a project can be looked at (or rewound to) as it stood on
 * an earlier day.
 *
 * Storage (browser store, synced to the account like the rest of the user's progress):
 *   FIELD_INDEX_KEY          the project list with a summary of each, plus personal bests
 *   projectKey(id)           { v, run }: the live campaign
 *   historyKey(id)           { v, snaps, log }: snapshots and activity entries
 * A deleted project's keys are written as null so the deletion syncs too.
 */

import { readStore, writeStore } from "@/lib/localStore";
import { ENVS, STAGES, drillTotals, grade, type Env, type FieldEvent, type FieldState } from "./model";
import { FIELD_KEY, readRecords, recordResult, restoreRun, serializeRun } from "./save";
import { EMPTY_INDEX, FIELD_INDEX_KEY, readIndex, type FieldIndex, type ProjectMeta } from "./projectIndex";

export { EMPTY_INDEX, FIELD_INDEX_KEY, readIndex, type FieldIndex, type ProjectMeta };

export const projectKey = (id: string) => `drillsim.field.p.${id}`;
export const historyKey = (id: string) => `drillsim.field.h.${id}`;

export const MAX_PROJECTS = 40;
const MAX_SNAPS = 24;
const MAX_LOG = 500;

/** Why a snapshot was taken: milestones survive thinning longest. */
export type SnapReason = "start" | "milestone" | "day" | "session" | "rewind";

export type Snapshot = {
  id: string;
  /** Real time it was taken. */
  at: string;
  reason: SnapReason;
  /** What was happening, e.g. "12¼ in section cased". */
  label: string;
  stage: FieldState["stage"];
  day: number;
  cost: number;
  run: FieldState;
};

export type ActivityKind = "info" | "good" | "warn" | "alarm" | "session" | "milestone";

export type Activity = {
  /** Real time. */
  at: string;
  kind: ActivityKind;
  text: string;
  /** Sim clock when it happened, e.g. "Day 23". */
  sim?: string;
  stage?: FieldState["stage"];
  /** Session entries: real seconds played. */
  sec?: number;
};

export type History = { v: 2; snaps: Snapshot[]; log: Activity[] };
export const EMPTY_HISTORY: History = { v: 2, snaps: [], log: [] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function newId() {
  return (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 16);
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

/** The live campaign of a project, rebuilt and paused, or null. */
export function loadProjectRun(id: string): FieldState | null {
  const raw = readStore(projectKey(id));
  return isObj(raw) ? restoreRun(raw.run) : null;
}

export function readHistory(id: string): History {
  const raw = readStore(historyKey(id));
  if (!isObj(raw)) return EMPTY_HISTORY;
  const snaps = Array.isArray(raw.snaps)
    ? raw.snaps.filter((x): x is Snapshot => isObj(x) && typeof x.id === "string" && typeof x.at === "string" && isObj(x.run))
    : [];
  const log = Array.isArray(raw.log) ? raw.log.filter((x): x is Activity => isObj(x) && typeof x.at === "string" && typeof x.text === "string") : [];
  return { v: 2, snaps, log };
}

/** A snapshot's campaign, rebuilt and paused. */
export function restoreSnapshot(snap: Snapshot): FieldState | null {
  return restoreRun(snap.run);
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

export function summarize(s: FieldState): Pick<ProjectMeta, "env" | "started" | "stage" | "stageIndex" | "day" | "cost" | "wells" | "ended"> {
  return {
    env: s.env,
    started: s.started,
    stage: s.stage,
    stageIndex: STAGES.findIndex((x) => x.id === s.stage),
    day: s.stage === "produce" && s.prod.online ? s.day + s.prod.day : s.day,
    cost: s.cost,
    wells: drillTotals(s).wells,
    ended: s.prod.ended,
  };
}

function writeIndex(next: FieldIndex) {
  writeStore(FIELD_INDEX_KEY, next, "user");
}

function updateIndex(fn: (ix: FieldIndex) => FieldIndex) {
  writeIndex(fn(readIndex(readStore(FIELD_INDEX_KEY))));
}

function writeHistory(id: string, h: History) {
  // A full browser store must not lose the campaign itself: drop the oldest snapshots and retry.
  let snaps = h.snaps;
  for (let i = 0; i < 4; i++) {
    if (writeStore(historyKey(id), { ...h, snaps }, "user")) return;
    snaps = snaps.slice(Math.ceil(snaps.length / 2));
  }
}

/** Create a project with a fresh campaign (not started yet). */
export function createProject(name: string, env: Env, run: FieldState): ProjectMeta {
  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id: newId(),
    name: name.trim().slice(0, 60) || `${ENVS[env].name} campaign`,
    createdAt: now,
    updatedAt: now,
    playSec: 0,
    ...summarize(run),
  };
  writeStore(projectKey(meta.id), { v: 2, run: serializeRun(run) }, "user");
  writeHistory(meta.id, { v: 2, snaps: [], log: [{ at: now, kind: "session", text: `Project created · ${ENVS[env].name}` }] });
  updateIndex((ix) => ({ ...ix, projects: [meta, ...ix.projects], last: meta.id }));
  return meta;
}

/** Save the live campaign and refresh its summary. `playSec` is added to the time spent. */
export function saveProject(id: string, s: FieldState, playSec = 0) {
  const now = new Date().toISOString();
  writeStore(projectKey(id), { v: 2, run: serializeRun(s) }, "user");
  updateIndex((ix) => {
    let records = ix.records;
    const projects = ix.projects.map((p) => {
      if (p.id !== id) return p;
      const next: ProjectMeta = { ...p, ...summarize(s), updatedAt: now, playSec: p.playSec + playSec };
      if (s.prod.ended && !p.ended) {
        const g = grade(s);
        next.letter = g.letter;
        next.score = g.score;
        records = recordResult(records, s);
      }
      return next;
    });
    return { ...ix, projects, records, last: id };
  });
}

export function renameProject(id: string, name: string) {
  const clean = name.trim().slice(0, 60);
  if (!clean) return;
  updateIndex((ix) => ({ ...ix, projects: ix.projects.map((p) => (p.id === id ? { ...p, name: clean } : p)) }));
}

export function deleteProject(id: string) {
  writeStore(projectKey(id), null, "user");
  writeStore(historyKey(id), null, "user");
  updateIndex((ix) => ({
    ...ix,
    projects: ix.projects.filter((p) => p.id !== id),
    deleted: { ...ix.deleted, [id]: new Date().toISOString() },
    last: ix.last === id ? null : ix.last,
  }));
}

/** Copy a project (campaign and history) under a new name. */
export function duplicateProject(id: string, name?: string): ProjectMeta | null {
  const ix = readIndex(readStore(FIELD_INDEX_KEY));
  const src = ix.projects.find((p) => p.id === id);
  const raw = readStore(projectKey(id));
  if (!src || !isObj(raw)) return null;
  const now = new Date().toISOString();
  const meta: ProjectMeta = { ...src, id: newId(), name: (name ?? `${src.name} (copy)`).slice(0, 60), createdAt: now, updatedAt: now };
  writeStore(projectKey(meta.id), raw, "user");
  const h = readHistory(id);
  const note: Activity = { at: now, kind: "session", text: `Copied from “${src.name}”` };
  writeHistory(meta.id, { ...h, log: [note, ...h.log].slice(0, MAX_LOG) });
  updateIndex((x) => ({ ...x, projects: [meta, ...x.projects] }));
  return meta;
}

/** Keep the history within bounds: milestones outlive the rest, and the newest outlive the oldest. */
function thin(snaps: Snapshot[]) {
  const out = [...snaps];
  while (out.length > MAX_SNAPS) {
    // Never drop the first (the start) or the newest few.
    const pool = out.slice(1, -4);
    const victim = pool.find((x) => x.reason !== "milestone") ?? pool[0];
    if (!victim) break;
    out.splice(out.indexOf(victim), 1);
  }
  return out;
}

/** Snapshot copy of a campaign: the mud log and production history thinned to keep it small. */
function compact(s: FieldState): FieldState {
  const c = serializeRun(s);
  c.drill.trace = c.drill.trace.filter((_, i, a) => i % 3 === 0 || i === a.length - 1);
  const every = Math.ceil(c.prod.history.length / 80);
  c.prod.history = c.prod.history.filter((_, i, a) => i % every === 0 || i === a.length - 1);
  c.events = c.events.slice(0, 10);
  return c;
}

export function addSnapshot(id: string, s: FieldState, reason: SnapReason, label: string) {
  const h = readHistory(id);
  const snap: Snapshot = { id: newId(), at: new Date().toISOString(), reason, label, stage: s.stage, day: summarize(s).day, cost: s.cost, run: compact(s) };
  writeHistory(id, { ...h, snaps: thin([...h.snaps, snap]) });
  return snap;
}

export function addActivity(id: string, entries: Activity[]) {
  if (!entries.length) return;
  const h = readHistory(id);
  writeHistory(id, { ...h, log: [...entries.slice().reverse(), ...h.log].slice(0, MAX_LOG) });
}

/** Turn mission-log events into activity entries (newest first in, any order out). */
export function eventsToActivity(events: FieldEvent[], s: FieldState): Activity[] {
  const at = new Date().toISOString();
  return events.map((e) => ({ at, kind: e.kind, text: e.text, sim: e.at, stage: s.stage }));
}

/** Rewind: the snapshot becomes the live campaign (the history is kept, and notes the rewind). */
export function rewindProject(id: string, snap: Snapshot) {
  const run = restoreSnapshot(snap);
  if (!run) return null;
  saveProject(id, run);
  addActivity(id, [{ at: new Date().toISOString(), kind: "session", text: `Rewound to ${new Date(snap.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · ${snap.label}`, stage: snap.stage }]);
  return run;
}

/**
 * First run with projects: the single saved campaign of earlier versions becomes a project,
 * and its personal bests carry over. Marks the old save so it is never imported twice.
 */
export function migrateLegacy() {
  if (readStore(FIELD_INDEX_KEY) !== undefined) return;
  const old = readStore(FIELD_KEY);
  const records = readRecords(old);
  writeIndex({ ...EMPTY_INDEX, records });
  if (!isObj(old) || old.migrated === true) return;
  const run = restoreRun(old.run);
  if (run && run.started && !run.prod.ended) {
    const meta = createProject(`${ENVS[run.env].name} campaign`, run.env, run);
    addSnapshot(meta.id, run, "start", "Imported from your saved campaign");
  }
  writeStore(FIELD_KEY, { ...old, run: null, migrated: true }, "user");
}
