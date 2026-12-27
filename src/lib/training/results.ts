/*
 * Training results sent to a company workspace, so an instructor can follow their trainees.
 * They arrive from the browser, so everything is checked and trimmed before it is stored.
 */

export type Scenario = "kick-drill" | "hazard-hunt" | "walk" | "field-session";

export const SCENARIO_LABEL: Record<Scenario, string> = {
  "kick-drill": "Kick drill",
  "hazard-hunt": "Hazard hunt",
  walk: "Rig walk",
  "field-session": "Field Life session",
};

export const isScenario = (v: unknown): v is Scenario => typeof v === "string" && v in SCENARIO_LABEL;

/** Scored scenarios (the others are activity). */
export const SCORED: Scenario[] = ["kick-drill", "hazard-hunt"];

export type ResultPart = { label: string; got: number; max: number; note: string };

export type ResultInput = {
  scenario: Scenario;
  /** 0–100 for scored scenarios, null for activity. */
  score: number | null;
  passed: boolean | null;
  /** Real seconds the attempt took. */
  seconds: number;
  summary: string;
  parts: ResultPart[];
  faults: string[];
};

export type ResultView = ResultInput & { id: string; at: string; userId: string; userName: string; you: boolean };

/** Where results go: the workspace picked on the training page, kept in this browser. */
export const SHARE_KEY = "drillsim.training.share";

export const RESULT_LIMITS = { perHour: 60, list: 400, summary: 200, note: 200, parts: 8, faults: 12 };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

export function sanitizeResult(v: unknown): ResultInput | null {
  if (!isObj(v) || !isScenario(v.scenario)) return null;
  const scored = SCORED.includes(v.scenario);
  const score = scored ? num(v.score, 0, 100) : null;
  if (scored && score === null) return null;
  const parts = Array.isArray(v.parts)
    ? v.parts
        .filter(isObj)
        .slice(0, RESULT_LIMITS.parts)
        .map((p) => ({ label: text(p.label, 60), got: num(p.got, 0, 100) ?? 0, max: num(p.max, 0, 100) ?? 0, note: text(p.note, RESULT_LIMITS.note) }))
        .filter((p) => p.label)
    : [];
  const faults = Array.isArray(v.faults) ? v.faults.map((f) => text(f, RESULT_LIMITS.note)).filter(Boolean).slice(0, RESULT_LIMITS.faults) : [];
  return {
    scenario: v.scenario,
    score: score === null ? null : Math.round(score),
    passed: scored ? v.passed === true : null,
    seconds: Math.round(num(v.seconds, 0, 86400) ?? 0),
    summary: text(v.summary, RESULT_LIMITS.summary),
    parts,
    faults,
  };
}

/** Line for the workspace activity feed. */
export function activityText(r: ResultInput) {
  const mins = Math.max(1, Math.round(r.seconds / 60));
  if (r.scenario === "field-session") return `played Field Life for ${mins} min${r.summary ? ` · ${r.summary}` : ""}`;
  if (r.scenario === "walk") return `walked the rig for ${mins} min`;
  return `completed the ${SCENARIO_LABEL[r.scenario].toLowerCase()}: ${r.score}/100${r.passed ? " (pass)" : ""}`;
}

export type ScenarioStats = { attempts: number; passes: number; best: number | null; last: number | null; lastPassed: boolean | null };

export type TraineeStats = {
  userId: string;
  name: string;
  scored: Record<"kick-drill" | "hazard-hunt", ScenarioStats>;
  /** Real seconds in Field Life sessions and rig walks. */
  practiceSeconds: number;
  lastAt: string | null;
};

const emptyStats = (): ScenarioStats => ({ attempts: 0, passes: 0, best: null, last: null, lastPassed: null });

/**
 * One row per trainee for the instructor's table. `people` lists everyone to show even with no
 * results yet; results from people who have since left are kept under the name they had.
 * `results` must be newest first, as the server lists them.
 */
export function traineeStats(results: ResultView[], people: { userId: string; name: string }[]): TraineeStats[] {
  const by = new Map<string, TraineeStats>();
  const row = (userId: string, name: string) => {
    let r = by.get(userId);
    if (!r) {
      r = { userId, name, scored: { "kick-drill": emptyStats(), "hazard-hunt": emptyStats() }, practiceSeconds: 0, lastAt: null };
      by.set(userId, r);
    }
    return r;
  };
  for (const p of people) row(p.userId, p.name);
  for (const x of results) {
    const r = row(x.userId, x.userName);
    r.lastAt ??= x.at;
    if (x.scenario === "kick-drill" || x.scenario === "hazard-hunt") {
      const st = r.scored[x.scenario];
      st.attempts++;
      if (x.passed) st.passes++;
      if (x.score !== null) {
        st.best = Math.max(st.best ?? 0, x.score);
        if (st.last === null) {
          st.last = x.score;
          st.lastPassed = x.passed;
        }
      }
    } else r.practiceSeconds += x.seconds;
  }
  return [...by.values()].sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name));
}
