"use client";

import Link from "next/link";
import { useState } from "react";
import { Award, ClipboardCheck, Clock, ListChecks, Play, Trophy } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { EXAM_PASS, examBank, getCourse, getPath, lessonHref } from "@/lib/learn/catalog";
import type { Question } from "@/lib/learn/types";
import { pathProgress, useLearn } from "@/lib/learn/progress";
import { Crumbs } from "./CourseView";
import { Quiz } from "./Quiz";

export function ExamView({ courseId }: { courseId: string }) {
  const course = getCourse(courseId)!;
  const { state, recordExam } = useLearn();
  const bank = examBank(course);
  const [order, setOrder] = useState<(Question & { from: string })[] | null>(null);
  const best = state.exams[course.id];
  const path = getPath(course.pathId)!;

  const start = () => {
    const arr = [...bank];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setOrder(arr);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { href: `/learn/${course.id}`, label: course.title }, { label: "Exam" }]} />
      <div className="rounded-2xl border border-line bg-panel surface-3d p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-accent text-accent-ink">
            <ClipboardCheck size={22} />
          </span>
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Course exam</div>
            <h1 className="text-[24px] font-semibold tracking-tight text-ink">{course.title}</h1>
          </div>
        </div>

        {!order ? (
          <div className="mt-6">
            <div className="grid gap-2.5 sm:grid-cols-3">
              {[
                [ListChecks, `${bank.length} questions`, "drawn from every lesson"],
                [Award, `${Math.round(EXAM_PASS * 100)}% to pass`, "counts toward the path certificate"],
                [Clock, `~${Math.max(5, Math.round(bank.length * 1.2))} min`, "untimed — take your time"],
              ].map(([Icon, a, b]) => {
                const I = Icon as typeof ListChecks;
                return (
                  <div key={a as string} className="rounded-xl border border-line bg-panel-2 px-4 py-3">
                    <I size={16} className="text-accent" />
                    <div className="mt-1.5 text-[14.5px] font-semibold text-ink">{a as string}</div>
                    <div className="text-[12px] text-ink-3">{b as string}</div>
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-[14px] leading-relaxed text-ink-2">
              Questions are shuffled each attempt. You will see the correct answers and explanations at the end. Calculation questions accept answers within a small tolerance — use a calculator.
            </p>
            {best && (
              <p className="mt-3 text-[13.5px] text-ink-2">
                Your best score: <span className="num font-semibold text-ink">{Math.round(best.best * 100)}%</span> on {best.at}
                {best.best >= EXAM_PASS && <span className="ml-1 font-semibold text-good-ink">· passed</span>}
              </p>
            )}
            <Button variant="primary" className="mt-6 h-11 px-6 text-[14px]" onClick={start}>
              <Play size={15} fill="currentColor" /> {best ? "Start a new attempt" : "Start exam"}
            </Button>
          </div>
        ) : (
          <div className="mt-6">
            <Quiz
              questions={order}
              mode="end"
              passMark={EXAM_PASS}
              onComplete={(s) => recordExam(course.id, s)}
              afterResults={(score) =>
                score >= EXAM_PASS ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-line bg-accent-soft px-4 py-3">
                    <div className="flex items-center gap-2 text-[14px] text-ink">
                      <Trophy size={17} className="text-accent" />
                      {pathProgress({ ...state, exams: { ...state.exams, [course.id]: { best: score, at: "" } } }, path.id).complete
                        ? `You have completed the ${path.title} path — your certificate is ready.`
                        : `Exam passed. Keep going to complete the ${path.title} path.`}
                    </div>
                    <Link href="/learn/certificates" className="text-[13.5px] font-semibold text-accent hover:underline">
                      View certificates →
                    </Link>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-line bg-panel-2 px-4 py-3 text-[13.5px] text-ink-2">
                    Review the lessons behind the questions you missed, then try again:
                    <span className="ml-1">
                      {course.lessons.map((l, i) => (
                        <Link key={l.slug} href={lessonHref(course.id, l.slug)} className="text-accent hover:underline">
                          {i ? ", " : ""}
                          {l.title}
                        </Link>
                      ))}
                    </span>
                  </div>
                )
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
