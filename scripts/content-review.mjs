#!/usr/bin/env node
/*
 * Exports the whole curriculum for a technical reviewer, as two spreadsheets (CSV, opens in Excel):
 *
 *   content-review/questions.csv   every quiz, in-lesson check and exam question, with the answer,
 *                                  tolerance and explanation, and empty Verdict / Comment columns
 *   content-review/lessons.csv     every paragraph, equation, worked example and table of every lesson
 *
 *   npm run content:review
 *
 * When the reviewer signs off, add them to src/lib/learn/review.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": `${root}src` } });
const { PATHS } = await jiti.import(`${root}src/lib/learn/catalog.ts`);

const cell = (v) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const letter = (i) => String.fromCharCode(65 + i);

const questions = [["Ref", "Path", "Course", "Level", "Lesson", "Where", "Type", "Question", "Options", "Correct answer", "Accepted range", "Explanation", "Verdict (OK / Fix)", "Reviewer comment"]];
const lessons = [["Ref", "Path", "Course", "Lesson", "Block", "Kind", "Content", "Verdict (OK / Fix)", "Reviewer comment"]];

const flat = (b) => {
  switch (b.t) {
    case "p":
    case "h":
      return b.text;
    case "list":
      return b.items.map((x, i) => `${b.ordered ? `${i + 1}.` : "•"} ${x}`).join("\n");
    case "eq":
      return [b.eq, ...(b.where ?? []).map(([k, v]) => `${k}: ${v}`), b.note ?? ""].filter(Boolean).join("\n");
    case "example":
      return [b.title, "Given: " + b.given.join("; "), ...b.steps.map((s, i) => `${i + 1}. ${s}`), "Answer: " + b.answer].join("\n");
    case "callout":
      return [b.title, b.text].filter(Boolean).join(": ");
    case "terms":
      return b.items.map(([k, v]) => `${k}: ${v}`).join("\n");
    case "table":
      return [b.caption, b.head.join(" | "), ...b.rows.map((r) => r.join(" | "))].filter(Boolean).join("\n");
    case "figure":
      return `[Figure: ${b.fig}] ${b.caption}`;
    default:
      return "";
  }
};

let qn = 0;
let ln = 0;
const addQ = (path, course, lesson, where, q) => {
  qn++;
  const base = [`Q${qn}`, path.title, course.title, course.level, lesson?.title ?? "", where];
  if (q.kind === "mc") {
    questions.push([...base, "Multiple choice", q.q, q.options.map((o, i) => `${letter(i)}) ${o}`).join("\n"), `${letter(q.answer)}) ${q.options[q.answer]}`, "", q.why, "", ""]);
  } else {
    const tol = Math.max(q.tolerance, Math.abs(q.answer) * 0.005);
    questions.push([...base, "Number", q.q, "", `${q.answer} ${q.unit}`.trim(), `${+(q.answer - tol).toFixed(4)} to ${+(q.answer + tol).toFixed(4)}`, q.why, "", ""]);
  }
};

for (const path of PATHS) {
  for (const course of path.courses) {
    for (const lesson of course.lessons) {
      lesson.blocks.forEach((b, i) => {
        if (b.t === "check") return addQ(path, course, lesson, "In-lesson check", b.q);
        ln++;
        lessons.push([`L${ln}`, path.title, course.title, lesson.title, i + 1, b.t, flat(b), "", ""]);
      });
      lesson.quiz.forEach((q) => addQ(path, course, lesson, "Lesson quiz", q));
    }
  }
}

const out = `${root}content-review`;
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/questions.csv`, csv(questions));
writeFileSync(`${out}/lessons.csv`, csv(lessons));
console.log(`Wrote ${qn} questions and ${ln} lesson blocks to content-review/ (questions.csv, lessons.csv).`);
