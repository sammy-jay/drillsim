import { COMPLETIONS } from "./content/completions";
import { DOWNSTREAM } from "./content/downstream";
import { DRILLING } from "./content/drilling";
import { FOUNDATIONS } from "./content/foundations";
import { HSE } from "./content/hse";
import { RIG } from "./content/rig";
import { SUBSURFACE } from "./content/subsurface";
import { WELL_CONTROL } from "./content/wellcontrol";
import type { Course, Lesson, PathDef, Question } from "./types";

/** Learning paths in the recommended order. */
export const PATHS: PathDef[] = [FOUNDATIONS, SUBSURFACE, RIG, DRILLING, WELL_CONTROL, COMPLETIONS, DOWNSTREAM, HSE];

export type CourseEntry = Course & { pathId: string; pathTitle: string };

export const COURSES: CourseEntry[] = PATHS.flatMap((p) => p.courses.map((c) => ({ ...c, pathId: p.id, pathTitle: p.title })));

export const lessonId = (courseId: string, slug: string) => `${courseId}/${slug}`;

export const ALL_LESSON_IDS: string[] = COURSES.flatMap((c) => c.lessons.map((l) => lessonId(c.id, l.slug)));

export const TOTALS = {
  paths: PATHS.length,
  courses: COURSES.length,
  lessons: ALL_LESSON_IDS.length,
  minutes: COURSES.reduce((s, c) => s + c.lessons.reduce((a, l) => a + l.minutes, 0), 0),
  questions: COURSES.reduce((s, c) => s + c.lessons.reduce((a, l) => a + l.quiz.length, 0), 0),
};

export function getPath(id: string) {
  return PATHS.find((p) => p.id === id) ?? null;
}

export function getCourse(id: string) {
  return COURSES.find((c) => c.id === id) ?? null;
}

export function getLesson(courseId: string, slug: string): { course: CourseEntry; lesson: Lesson; index: number } | null {
  const course = getCourse(courseId);
  if (!course) return null;
  const index = course.lessons.findIndex((l) => l.slug === slug);
  if (index < 0) return null;
  return { course, lesson: course.lessons[index], index };
}

/** The next lesson across the whole curriculum (for "continue" buttons). */
export function nextLessonAfter(courseId: string, slug: string) {
  const flat = COURSES.flatMap((c) => c.lessons.map((l) => ({ course: c, lesson: l })));
  const i = flat.findIndex((x) => x.course.id === courseId && x.lesson.slug === slug);
  return i >= 0 && i < flat.length - 1 ? flat[i + 1] : null;
}

export function courseMinutes(c: Course) {
  return c.lessons.reduce((s, l) => s + l.minutes, 0);
}

/** Exam question bank for a course: every lesson-quiz question plus inline checks. */
export function examBank(c: Course): (Question & { from: string })[] {
  return c.lessons.flatMap((l) => [
    ...l.quiz.map((q) => ({ ...q, from: l.title })),
    ...l.blocks.filter((b) => b.t === "check").map((b) => ({ ...(b as { t: "check"; q: Question }).q, from: l.title })),
  ]);
}

export const EXAM_PASS = 0.8;
export const QUIZ_PASS = 0.7;

export const lessonHref = (courseId: string, slug: string) => `/learn/${courseId}/${slug}`;
