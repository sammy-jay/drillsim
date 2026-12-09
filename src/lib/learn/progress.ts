"use client";

import { useCallback } from "react";
import { useLocalStore } from "../localStore";
import { COURSES, EXAM_PASS, PATHS, QUIZ_PASS } from "./catalog";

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

export function todayKey(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function addDays(key: string, n: number) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return todayKey(dt);
}

const uniq = (a: string[]) => [...new Set(a)];

export function useLearn() {
  const [raw, setRaw] = useLocalStore<LearnState>(LEARN_KEY, EMPTY_LEARN);
  const state: LearnState = { ...EMPTY_LEARN, ...raw };

  const update = useCallback(
    (fn: (s: LearnState) => LearnState) =>
      setRaw((prev) => {
        const base = { ...EMPTY_LEARN, ...prev };
        const next = fn(base);
        return { ...next, days: uniq([...next.days, todayKey()]).slice(-400) };
      }),
    [setRaw],
  );

  const markComplete = useCallback((id: string) => update((s) => ({ ...s, completed: uniq([...s.completed, id]), last: id })), [update]);

  const recordQuiz = useCallback(
    (id: string, score: number) =>
      update((s) => ({
        ...s,
        quiz: { ...s.quiz, [id]: Math.max(score, s.quiz[id] ?? 0) },
        passed: score >= QUIZ_PASS ? uniq([...s.passed, id]) : s.passed,
        completed: score >= QUIZ_PASS ? uniq([...s.completed, id]) : s.completed,
        last: id,
      })),
    [update],
  );

  const recordExam = useCallback(
    (courseId: string, score: number) =>
      update((s) => {
        const prev = s.exams[courseId];
        const improved = !prev || score > prev.best;
        return { ...s, exams: { ...s.exams, [courseId]: improved ? { best: score, at: todayKey() } : prev } };
      }),
    [update],
  );

  const setLast = useCallback((id: string) => setRaw((prev) => ({ ...EMPTY_LEARN, ...prev, last: id })), [setRaw]);
  const setName = useCallback((name: string) => setRaw((prev) => ({ ...EMPTY_LEARN, ...prev, name })), [setRaw]);

  const reviewCard = useCallback(
    (id: string, known: boolean) =>
      update((s) => {
        const cur = s.cards[id] ?? { box: 0, due: todayKey() };
        const box = known ? Math.min(5, cur.box + 1) : 0;
        const interval = [0, 1, 2, 4, 8, 16][box];
        return { ...s, reviews: s.reviews + 1, cards: { ...s.cards, [id]: { box, due: addDays(todayKey(), interval) } } };
      }),
    [update],
  );

  const mergeRemote = useCallback(
    (completed: string[], passed: string[]) =>
      setRaw((prev) => {
        const base = { ...EMPTY_LEARN, ...prev };
        return { ...base, completed: uniq([...base.completed, ...completed]), passed: uniq([...base.passed, ...passed]) };
      }),
    [setRaw],
  );

  const reset = useCallback(() => setRaw(EMPTY_LEARN), [setRaw]);

  return { state, markComplete, recordQuiz, recordExam, setLast, setName, reviewCard, mergeRemote, reset };
}

/* ------------------------------------------------------------------ */
/* Derived metrics                                                     */
/* ------------------------------------------------------------------ */
export function streak(days: string[]) {
  if (days.length === 0) return 0;
  const set = new Set(days);
  let d = todayKey();
  if (!set.has(d)) {
    d = addDays(d, -1);
    if (!set.has(d)) return 0;
  }
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const examPassed = (s: LearnState, courseId: string) => (s.exams[courseId]?.best ?? 0) >= EXAM_PASS;

export function courseProgress(s: LearnState, courseId: string) {
  const c = COURSES.find((x) => x.id === courseId);
  if (!c) return { done: 0, total: 0, pct: 0 };
  const done = c.lessons.filter((l) => s.completed.includes(`${c.id}/${l.slug}`)).length;
  return { done, total: c.lessons.length, pct: c.lessons.length ? done / c.lessons.length : 0 };
}

export function pathProgress(s: LearnState, pathId: string) {
  const p = PATHS.find((x) => x.id === pathId);
  if (!p) return { done: 0, total: 0, pct: 0, exams: 0, complete: false };
  let done = 0,
    total = 0,
    exams = 0;
  for (const c of p.courses) {
    const cp = courseProgress(s, c.id);
    done += cp.done;
    total += cp.total;
    if (examPassed(s, c.id)) exams++;
  }
  return { done, total, pct: total ? done / total : 0, exams, complete: exams === p.courses.length };
}

export function xpOf(s: LearnState) {
  const perfect = Object.values(s.quiz).filter((v) => v >= 1).length;
  const exams = Object.values(s.exams).filter((e) => e.best >= EXAM_PASS).length;
  return s.completed.length * 20 + s.passed.length * 10 + perfect * 5 + exams * 100 + Math.min(s.reviews, 500);
}

export const LEVELS = [
  { at: 0, title: "Roustabout" },
  { at: 100, title: "Floorhand" },
  { at: 300, title: "Derrickhand" },
  { at: 600, title: "Assistant Driller" },
  { at: 1000, title: "Driller" },
  { at: 1600, title: "Toolpusher" },
  { at: 2400, title: "Drilling Engineer" },
  { at: 3400, title: "Drilling Superintendent" },
  { at: 4600, title: "Well Engineering Lead" },
];

export function levelOf(xp: number) {
  let i = 0;
  while (i < LEVELS.length - 1 && xp >= LEVELS[i + 1].at) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    title: cur.title,
    next: next?.title ?? null,
    toNext: next ? next.at - xp : 0,
    pct: next ? (xp - cur.at) / (next.at - cur.at) : 1,
  };
}

export type Badge = { id: string; title: string; desc: string; earned: boolean };

export function badgesOf(s: LearnState): Badge[] {
  const st = streak(s.days);
  const perfect = Object.values(s.quiz).filter((v) => v >= 1).length;
  const examCount = Object.values(s.exams).filter((e) => e.best >= EXAM_PASS).length;
  const totalLessons = COURSES.reduce((a, c) => a + c.lessons.length, 0);
  const pathsDone = PATHS.filter((p) => pathProgress(s, p.id).complete).length;
  return [
    { id: "first", title: "Spudded in", desc: "Complete your first lesson", earned: s.completed.length >= 1 },
    { id: "ten", title: "Making hole", desc: "Complete 10 lessons", earned: s.completed.length >= 10 },
    { id: "half", title: "Halfway to TD", desc: "Complete half of all lessons", earned: s.completed.length >= totalLessons / 2 },
    { id: "ace", title: "Quiz ace", desc: "Score 100 % on 5 lesson quizzes", earned: perfect >= 5 },
    { id: "exam", title: "Certified hand", desc: "Pass a course exam", earned: examCount >= 1 },
    { id: "streak3", title: "On a roll", desc: "Learn 3 days in a row", earned: st >= 3 },
    { id: "streak7", title: "Full hitch", desc: "Learn 7 days in a row", earned: st >= 7 },
    { id: "cards", title: "Card shark", desc: "Review 100 flashcards", earned: s.reviews >= 100 },
    { id: "wc", title: "Well secured", desc: "Complete the Well Control path", earned: pathProgress(s, "well-control").complete },
    { id: "path", title: "Path complete", desc: "Earn your first path certificate", earned: pathsDone >= 1 },
    { id: "all", title: "Well delivered", desc: "Complete every learning path", earned: pathsDone === PATHS.length },
  ];
}

/** The lesson a learner should open next. */
export function nextUp(s: LearnState) {
  if (s.last) {
    const [cid, slug] = s.last.split("/");
    const c = COURSES.find((x) => x.id === cid);
    if (c) {
      const idx = c.lessons.findIndex((l) => l.slug === slug);
      if (idx >= 0 && !s.completed.includes(s.last)) return { course: c, lesson: c.lessons[idx], resume: true };
      const after = c.lessons.slice(idx + 1).find((l) => !s.completed.includes(`${c.id}/${l.slug}`));
      if (after) return { course: c, lesson: after, resume: false };
    }
  }
  for (const c of COURSES) {
    const l = c.lessons.find((x) => !s.completed.includes(`${c.id}/${x.slug}`));
    if (l) return { course: c, lesson: l, resume: false };
  }
  return null;
}
