import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COURSES, PATHS, examBank, getLesson } from "@/lib/learn/catalog";
import { GLOSSARY } from "@/lib/learn/glossary";
import type { Question } from "@/lib/learn/types";

/*
 * Structural checks on the course catalogue, so a content edit can't ship a broken lesson:
 * unique ids, answerable questions, working practice links and glossary links.
 * (Whether the content is technically right is for the subject-matter review: npm run content:review.)
 */

const APP = path.join(process.cwd(), "src", "app");

function routes() {
  const out: string[] = [];
  (function walk(dir: string, base: string) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name), base + (f.name.startsWith("(") ? "" : "/" + f.name));
      else if (f.name === "page.tsx") out.push(base || "/");
    }
  })(APP, "");
  return out.map((r) => new RegExp("^" + r.replace(/\[[^\]]+\]/g, "[^/]+") + "$"));
}
const ROUTES = routes();
const routeExists = (href: string) => ROUTES.some((r) => r.test(href.split(/[?#]/)[0]));

const lessons = COURSES.flatMap((c) => c.lessons.map((l) => ({ c, l, where: `${c.id}/${l.slug}` })));
const questions = lessons.flatMap(({ l, where }) => [
  ...l.quiz.map((q) => ({ q, where })),
  ...l.blocks.flatMap((b) => (b.t === "check" ? [{ q: b.q, where: `${where} (inline)` }] : [])),
]);

function questionProblems(q: Question): string[] {
  const p: string[] = [];
  if (!q.q || q.q.trim().length < 6) p.push("question text too short");
  if (!q.why || q.why.trim().length < 15) p.push("explanation missing");
  if (q.kind === "mc") {
    if (q.options.length < 3) p.push("fewer than 3 options");
    if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) p.push("answer index out of range");
    if (q.options.some((o) => !o.trim())) p.push("empty option");
    if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length) p.push("duplicate options");
    if (q.options.some((o) => /\b(all|none) of the above\b/i.test(o))) p.push('"all/none of the above" option');
  } else {
    if (!Number.isFinite(q.answer)) p.push("numeric answer not finite");
    if (!(q.tolerance > 0)) p.push("tolerance must be positive");
    if (!q.unit && q.unit !== "") p.push("unit missing");
  }
  return p;
}

describe("course catalogue", () => {
  it("has paths, each with courses", () => {
    expect(PATHS.length).toBeGreaterThan(0);
    for (const p of PATHS) expect(p.courses.length, p.id).toBeGreaterThan(0);
  });

  it("uses unique kebab-case ids", () => {
    const pathIds = PATHS.map((p) => p.id);
    expect(new Set(pathIds).size).toBe(pathIds.length);
    const courseIds = COURSES.map((c) => c.id);
    expect(new Set(courseIds).size).toBe(courseIds.length);
    for (const id of [...pathIds, ...courseIds]) expect(id).toMatch(/^[a-z0-9-]+$/);
    for (const c of COURSES) {
      const slugs = c.lessons.map((l) => l.slug);
      expect(new Set(slugs).size, c.id).toBe(slugs.length);
      for (const s of slugs) expect(s, c.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("gives every course outcomes, lessons and a big enough exam bank", () => {
    for (const c of COURSES) {
      expect(c.outcomes.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.lessons.length, c.id).toBeGreaterThanOrEqual(3);
      expect(examBank(c).length, c.id).toBeGreaterThanOrEqual(10);
    }
  });

  it("gives every lesson a summary, objectives, sections, takeaways and a quiz", () => {
    const bad: string[] = [];
    for (const { l, where } of lessons) {
      if (!l.summary || l.summary.length < 30) bad.push(`${where}: summary`);
      if (l.objectives.length < 2) bad.push(`${where}: objectives`);
      if (l.takeaways.length < 3) bad.push(`${where}: takeaways`);
      if (l.quiz.length < 3) bad.push(`${where}: quiz`);
      if (!(l.minutes >= 4 && l.minutes <= 45)) bad.push(`${where}: minutes ${l.minutes}`);
      if (l.blocks.filter((b) => b.t === "h").length < 2) bad.push(`${where}: fewer than 2 headings`);
      if (l.blocks[0]?.t === "h") bad.push(`${where}: starts with a heading`);
      for (const b of l.blocks) {
        if (b.t === "table") for (const r of b.rows) if (r.length !== b.head.length) bad.push(`${where}: table row width`);
        if (b.t === "example" && (!b.steps.length || !b.answer)) bad.push(`${where}: example "${b.title}" incomplete`);
        if (b.t === "list" && b.items.length < 2) bad.push(`${where}: one-item list`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("only has answerable questions", () => {
    const bad = questions.flatMap(({ q, where }) => questionProblems(q).map((p) => `${where}: ${p} — "${q.q.slice(0, 60)}"`));
    expect(bad).toEqual([]);
  });

  it("does not repeat a question", () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const { q, where } of questions) {
      const k = q.q.trim().toLowerCase();
      if (seen.has(k)) dupes.push(`${where} repeats ${seen.get(k)}: "${q.q.slice(0, 60)}"`);
      else seen.set(k, where);
    }
    expect(dupes).toEqual([]);
  });

  it("does not give the answer away by making it much longer than the others", () => {
    const bad = questions.flatMap(({ q, where }) => {
      if (q.kind !== "mc" || q.options.length < 3) return [];
      const lens = q.options.map((o) => o.length);
      const other = Math.max(...lens.filter((_, i) => i !== q.answer));
      return lens[q.answer] > 1.9 * other && lens[q.answer] > 40 ? [`${where}: "${q.q.slice(0, 60)}"`] : [];
    });
    expect(bad).toEqual([]);
  });

  it("links practice to pages that exist", () => {
    const bad = COURSES.flatMap((c) => (c.practice ?? []).filter((p) => !routeExists(p.href)).map((p) => `${c.id}: ${p.href}`));
    expect(bad).toEqual([]);
  });

  it("finds every lesson by course and slug", () => {
    for (const { c, l } of lessons) expect(getLesson(c.id, l.slug)?.lesson.slug).toBe(l.slug);
    expect(getLesson("no-such-course", "x")).toBeNull();
  });
});

describe("glossary", () => {
  it("links each term to a real course, once", () => {
    const ids = new Set(COURSES.map((c) => c.id));
    expect(GLOSSARY.filter((g) => !ids.has(g.course)).map((g) => g.term)).toEqual([]);
    const terms = GLOSSARY.map((g) => g.term.toLowerCase());
    expect(new Set(terms).size).toBe(terms.length);
    for (const g of GLOSSARY) expect(g.def.length, g.term).toBeGreaterThan(10);
  });
});
