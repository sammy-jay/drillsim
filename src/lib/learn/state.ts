/*
 * Learning-progress state shape and merge rules. Deliberately not a client module so the
 * user-data route can merge progress on the server.
 */

export type LearnState = {
  completed: string[];
  passed: string[];
  quiz: Record<string, number>;
  exams: Record<string, { best: number; at: string }>;
  days: string[];
  last: string | null;
  cards: Record<string, { box: number; due: string }>;
  reviews: number;
  name: string;
};

export const EMPTY_LEARN: LearnState = {
  completed: [],
  passed: [],
  quiz: {},
  exams: {},
  days: [],
  last: null,
  cards: {},
  reviews: 0,
  name: "",
};

export const LEARN_KEY = "drillsim.learn.v2";

const MAX_IDS = 5000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : null);
const strList = (v: unknown, max = MAX_IDS) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 200))].slice(-max) : [];
const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

function record<T>(v: unknown, each: (x: unknown) => T | null): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(v)) return out;
  let n = 0;
  for (const [k, x] of Object.entries(v)) {
    if (k.length > 200 || ++n > MAX_IDS) continue;
    const value = each(x);
    if (value !== null) out[k] = value;
  }
  return out;
}

/** Coerces untrusted input (old local data, request bodies) into a valid LearnState. */
export function sanitizeLearn(input: unknown): LearnState {
  if (!isObj(input)) return EMPTY_LEARN;
  return {
    completed: strList(input.completed),
    passed: strList(input.passed),
    quiz: record(input.quiz, (x) => num(x, 0, 1)),
    exams: record(input.exams, (x) => {
      if (!isObj(x)) return null;
      const best = num(x.best, 0, 1);
      const at = str(x.at, 40);
      return best === null || at === null ? null : { best, at };
    }),
    days: strList(input.days, 400),
    last: str(input.last),
    cards: record(input.cards, (x) => {
      if (!isObj(x)) return null;
      const box = num(x.box, 0, 5);
      const due = str(x.due, 40);
      return box === null || due === null ? null : { box, due };
    }),
    reviews: num(input.reviews, 0, 1_000_000) ?? 0,
    name: str(input.name, 80) ?? "",
  };
}

const union = (a: string[], b: string[], max = MAX_IDS) => [...new Set([...a, ...b])].slice(-max);

/**
 * Combines progress from two devices without losing any of it: completions are unioned,
 * scores keep the best, and the newer side (`b`) wins for "last opened" and the name.
 */
export function mergeLearn(a: LearnState, b: LearnState): LearnState {
  const quiz = { ...a.quiz };
  for (const [k, v] of Object.entries(b.quiz)) quiz[k] = Math.max(v, quiz[k] ?? 0);

  const exams = { ...a.exams };
  for (const [k, v] of Object.entries(b.exams)) if (!exams[k] || v.best > exams[k].best) exams[k] = v;

  return {
    completed: union(a.completed, b.completed),
    passed: union(a.passed, b.passed),
    quiz,
    exams,
    days: union(a.days, b.days, 1000).sort().slice(-400),
    last: b.last ?? a.last,
    cards: { ...a.cards, ...b.cards },
    reviews: Math.max(a.reviews, b.reviews),
    name: b.name || a.name,
  };
}
