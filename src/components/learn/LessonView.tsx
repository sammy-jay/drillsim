"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCheck, Clock, ExternalLink, ListChecks, Sparkles, Target, Trophy } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { getLesson, lessonHref, nextLessonAfter, QUIZ_PASS } from "@/lib/learn/catalog";
import { courseProgress, useLearn } from "@/lib/learn/progress";
import { Blocks } from "./Blocks";
import { Crumbs } from "./CourseView";
import { Quiz } from "./Quiz";
import { Rich } from "./Rich";
import { Bar, LevelChip } from "./ui";

export function LessonView({ courseId, slug }: { courseId: string; slug: string }) {
  const found = getLesson(courseId, slug)!;
  const { course, lesson, index } = found;
  const id = `${course.id}/${lesson.slug}`;
  const { state, markComplete, recordQuiz, setLast } = useLearn();
  const done = state.completed.includes(id);
  const best = state.quiz[id];
  const cp = courseProgress(state, course.id);
  const prev = index > 0 ? course.lessons[index - 1] : null;
  const nextInCourse = index < course.lessons.length - 1 ? course.lessons[index + 1] : null;
  const nextGlobal = nextLessonAfter(course.id, lesson.slug);

  useEffect(() => {
    setLast(id);
  }, [id, setLast]);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
      <article className="min-w-0">
        <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { href: `/learn/${course.id}`, label: course.title }, { label: `Lesson ${index + 1}` }]} />

        <header className="mb-6">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
            <LevelChip level={course.level} />
            <span>
              Lesson {index + 1} of {course.lessons.length}
            </span>
            <span className="flex items-center gap-1">
              <Clock size={12} /> {lesson.minutes} min
            </span>
            {done && (
              <span className="flex items-center gap-1 font-medium text-good-ink">
                <Check size={13} /> Completed
              </span>
            )}
          </div>
          <h1 className="mt-3 text-[30px] font-semibold leading-[1.15] tracking-tight text-ink sm:text-[36px]">{lesson.title}</h1>
          <p className="mt-3 max-w-[70ch] text-[17px] leading-relaxed text-ink-2">{lesson.summary}</p>
        </header>

        <div className="mb-8 rounded-xl border border-line bg-panel surface-3d p-5">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">
            <Target size={14} className="text-accent" /> By the end of this lesson you can
          </div>
          <ul className="flex flex-col gap-1.5">
            {lesson.objectives.map((o) => (
              <li key={o} className="flex gap-2 text-[14.5px] text-ink">
                <Check size={16} className="mt-0.5 shrink-0 text-accent" />
                {o}
              </li>
            ))}
          </ul>
        </div>

        <div className="max-w-[76ch]">
          <Blocks blocks={lesson.blocks} />
        </div>

        <section className="mt-10 max-w-[76ch] rounded-xl border border-line bg-panel surface-3d p-5 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-ink">
            <Sparkles size={16} className="text-accent" /> Key takeaways
          </h2>
          <ul className="flex flex-col gap-2">
            {lesson.takeaways.map((t) => (
              <li key={t} className="flex gap-2.5 text-[14.5px] leading-relaxed text-ink-2">
                <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent" />
                <Rich text={t} />
              </li>
            ))}
          </ul>
        </section>

        <section id="quiz" className="mt-8 max-w-[76ch] scroll-mt-20 rounded-xl border border-line bg-panel surface-3d p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <ListChecks size={17} className="text-accent" /> Lesson quiz
            </h2>
            <span className="text-[12.5px] text-ink-3">
              Score {Math.round(QUIZ_PASS * 100)}% to complete the lesson{best !== undefined ? ` · best ${Math.round(best * 100)}%` : ""}
            </span>
          </div>
          <Quiz
            questions={lesson.quiz}
            mode="immediate"
            passMark={QUIZ_PASS}
            onComplete={(score) => recordQuiz(id, score)}
            afterResults={(score) =>
              score >= QUIZ_PASS && (nextInCourse || nextGlobal) ? (
                <div className="mt-3 flex justify-end">
                  <Link
                    href={nextInCourse ? lessonHref(course.id, nextInCourse.slug) : lessonHref(nextGlobal!.course.id, nextGlobal!.lesson.slug)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[13.5px] font-semibold text-accent-ink hover:brightness-110"
                  >
                    Next lesson <ArrowRight size={15} />
                  </Link>
                </div>
              ) : null
            }
          />
        </section>

        <div className="mt-8 flex max-w-[76ch] flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
          {prev ? (
            <Link href={lessonHref(course.id, prev.slug)} className="group flex items-center gap-2 text-[13.5px] text-ink-2 hover:text-ink">
              <ArrowLeft size={15} />
              <span>
                <span className="block text-[11px] uppercase tracking-wider text-ink-3">Previous</span>
                {prev.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {!done && (
            <Button variant="secondary" onClick={() => markComplete(id)}>
              <CheckCheck size={15} /> Mark as read
            </Button>
          )}
          {nextInCourse ? (
            <Link href={lessonHref(course.id, nextInCourse.slug)} className="group flex items-center gap-2 text-right text-[13.5px] text-ink-2 hover:text-ink">
              <span>
                <span className="block text-[11px] uppercase tracking-wider text-ink-3">Next</span>
                {nextInCourse.title}
              </span>
              <ArrowRight size={15} />
            </Link>
          ) : (
            <Link href={`/learn/${course.id}/exam`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[13.5px] font-semibold text-accent-ink hover:brightness-110">
              <Trophy size={15} /> Take the course exam
            </Link>
          )}
        </div>
      </article>

      <aside className="hidden xl:block">
        <div className="sticky top-6 flex flex-col gap-4">
          <div className="rounded-xl border border-line bg-panel surface-3d p-4">
            <Link href={`/learn/${course.id}`} className="text-[13.5px] font-semibold text-ink hover:text-accent">
              {course.title}
            </Link>
            <div className="mt-2 flex items-center gap-2">
              <Bar pct={cp.pct} className="flex-1" />
              <span className="num text-[11.5px] text-ink-3">
                {cp.done}/{cp.total}
              </span>
            </div>
            <ol className="mt-3 flex flex-col gap-0.5">
              {course.lessons.map((l, i) => {
                const lid = `${course.id}/${l.slug}`;
                const isCur = l.slug === lesson.slug;
                const isDone = state.completed.includes(lid);
                return (
                  <li key={l.slug}>
                    <Link
                      href={lessonHref(course.id, l.slug)}
                      aria-current={isCur ? "page" : undefined}
                      className={cn("flex items-start gap-2 rounded-lg px-2 py-1.5 text-[12.5px] leading-snug transition", isCur ? "bg-accent-soft text-ink" : "text-ink-2 hover:bg-panel-2 hover:text-ink")}
                    >
                      <span className={cn("num mt-px grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-semibold", isDone ? "bg-[var(--good)] text-white" : isCur ? "bg-accent text-accent-ink" : "bg-panel-3 text-ink-3")}>
                        {isDone ? <Check size={11} /> : i + 1}
                      </span>
                      {l.title}
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link href={`/learn/${course.id}/exam`} className="mt-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-panel-2 hover:text-ink">
                  <Trophy size={14} className="text-accent" /> Course exam
                </Link>
              </li>
            </ol>
          </div>
          {course.practice && (
            <div className="rounded-xl border border-line bg-panel surface-3d p-4">
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">Practise it</div>
              <ul className="flex flex-col gap-1.5">
                {course.practice.map((p) => (
                  <li key={p.href}>
                    <Link href={p.href} className="flex items-center justify-between gap-2 rounded-lg bg-panel-2 px-2.5 py-2 text-[12.5px] text-ink hover:text-accent">
                      {p.label}
                      <ExternalLink size={12} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
