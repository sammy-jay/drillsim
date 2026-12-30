"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, ChevronRight, CircleDashed, ClipboardCheck, Clock, ExternalLink, Play, Target, Trophy } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import { courseMinutes, EXAM_PASS, examBank, getCourse, lessonHref, QUIZ_PASS } from "@/lib/learn/catalog";
import { courseProgress, examPassed, useLearn } from "@/lib/learn/progress";
import { reviewersFor } from "@/lib/learn/review";
import { LevelChip, ProgressRing } from "./ui";

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-[12.5px] text-ink-3">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={13} />}
          {it.href ? (
            <Link href={it.href} className="hover:text-ink">
              {it.label}
            </Link>
          ) : (
            <span className="text-ink-2">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function CourseView({ courseId }: { courseId: string }) {
  const course = getCourse(courseId)!;
  const { state } = useLearn();
  const cp = courseProgress(state, course.id);
  const exam = state.exams[course.id];
  const passed = examPassed(state, course.id);
  const firstOpen = course.lessons.find((l) => !state.completed.includes(`${course.id}/${l.slug}`)) ?? course.lessons[0];
  const bank = examBank(course);

  return (
    <div>
      <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { href: `/learn#path-${course.pathId}`, label: course.pathTitle }, { label: course.title }]} />

      <section className="relative overflow-hidden rounded-2xl border border-line bg-panel surface-3d p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-accent-soft blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2">
              <LevelChip level={course.level} />
              <span className="text-[12px] text-ink-3">{course.pathTitle}</span>
            </div>
            <h1 className="mt-3 text-[30px] font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">{course.title}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{course.summary}</p>
            <div className="num mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-3">
              <span>{course.lessons.length} lessons</span>
              <span>{courseMinutes(course)} min</span>
              <span>{bank.length}-question exam</span>
            </div>
            {reviewersFor(course.id).map((r) => (
              <p key={r.name} className="mt-3 flex items-center gap-1.5 text-[12.5px] text-ink-2">
                <BadgeCheck size={14} className="shrink-0 text-accent" />
                Technically reviewed by <span className="font-medium text-ink">{r.name}</span>, {r.role}
              </p>
            ))}
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link href={lessonHref(course.id, firstOpen.slug)} className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-[14px] font-semibold text-accent-ink hover:brightness-110">
                <Play size={15} fill="currentColor" /> {cp.done === 0 ? "Start course" : cp.done === cp.total ? "Review course" : "Continue"}
              </Link>
              <Link href={`/learn/${course.id}/exam`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-panel-2 px-5 text-[14px] font-medium text-ink hover:border-line-strong">
                <ClipboardCheck size={15} /> {passed ? "Retake exam" : "Take the exam"}
              </Link>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-panel-2 px-6 py-5">
            <ProgressRing pct={cp.pct} size={88} stroke={7} />
            <div className="num text-[12.5px] text-ink-3">
              {cp.done} of {cp.total} lessons
            </div>
            {exam && (
              <div className={cn("flex items-center gap-1 text-[12.5px] font-medium", passed ? "text-good-ink" : "text-ink-2")}>
                <Trophy size={13} /> Exam best {Math.round(exam.best * 100)}%
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section>
          <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">Lessons</h2>
          <ol className="flex flex-col gap-2.5">
            {course.lessons.map((l, i) => {
              const id = `${course.id}/${l.slug}`;
              const done = state.completed.includes(id);
              const best = state.quiz[id];
              return (
                <li key={l.slug}>
                  <Link href={lessonHref(course.id, l.slug)} className="group flex items-start gap-4 rounded-xl border border-line bg-panel surface-3d p-4 transition hover:border-accent-line">
                    <span className={cn("num mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold", done ? "bg-[var(--good)] text-white" : "bg-panel-3 text-ink-2")}>
                      {done ? <Check size={16} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15.5px] font-semibold tracking-tight text-ink group-hover:text-accent">{l.title}</div>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{l.summary}</p>
                      <div className="num mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-ink-3">
                        <span className="flex items-center gap-1">
                          <Clock size={12} /> {l.minutes} min
                        </span>
                        <span>{l.quiz.length}-question quiz</span>
                        {best !== undefined && (
                          <span className={cn("font-medium", best >= QUIZ_PASS ? "text-good-ink" : "text-ink-2")}>Best {Math.round(best * 100)}%</span>
                        )}
                      </div>
                    </div>
                    <ArrowRight size={16} className="mt-1.5 shrink-0 text-ink-3 group-hover:text-accent" />
                  </Link>
                </li>
              );
            })}
            <li>
              <Link href={`/learn/${course.id}/exam`} className={cn("group flex items-center gap-4 rounded-xl border p-4 transition", passed ? "border-[color-mix(in_oklab,var(--good)_40%,transparent)] bg-[color-mix(in_oklab,var(--good)_8%,transparent)]" : "border-dashed border-line-strong bg-panel hover:border-accent-line")}>
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", passed ? "bg-[var(--good)] text-white" : "bg-accent text-accent-ink")}>
                  <Trophy size={16} />
                </span>
                <div className="flex-1">
                  <div className="text-[15.5px] font-semibold text-ink">Course exam</div>
                  <div className="text-[13px] text-ink-3">
                    {bank.length} questions from every lesson · pass mark {Math.round(EXAM_PASS * 100)}%
                    {exam ? ` · best ${Math.round(exam.best * 100)}%` : ""}
                  </div>
                </div>
                <ArrowRight size={16} className="text-ink-3 group-hover:text-accent" />
              </Link>
            </li>
          </ol>
        </section>

        <aside className="flex flex-col gap-4">
          <div className="rounded-xl border border-line bg-panel surface-3d p-5">
            <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-ink">
              <Target size={15} className="text-accent" /> What you will learn
            </h2>
            <ul className="flex flex-col gap-2">
              {course.outcomes.map((o) => (
                <li key={o} className="flex gap-2 text-[13.5px] leading-snug text-ink-2">
                  <Check size={15} className="mt-0.5 shrink-0 text-good-ink" />
                  {o}
                </li>
              ))}
            </ul>
          </div>
          {course.practice && (
            <div className="rounded-xl border border-line bg-panel surface-3d p-5">
              <h2 className="mb-1 text-[14px] font-semibold text-ink">Practise in DrillSim</h2>
              <p className="mb-3 text-[12.5px] text-ink-3">Apply the course with the interactive engineering tools.</p>
              <ul className="flex flex-col gap-1.5">
                {course.practice.map((p) => (
                  <li key={p.href}>
                    <Link href={p.href} className="flex items-center justify-between gap-2 rounded-lg bg-panel-2 px-3 py-2 text-[13px] text-ink hover:text-accent">
                      {p.label}
                      <ExternalLink size={13} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="rounded-xl border border-line bg-panel surface-3d p-5 text-[12.5px] leading-relaxed text-ink-3">
            <CircleDashed size={15} className="mb-1.5 text-ink-3" />
            Complete a lesson by passing its quiz ({Math.round(QUIZ_PASS * 100)}%) or marking it read. Pass every course exam in a path to earn its certificate.
          </div>
        </aside>
      </div>
    </div>
  );
}
