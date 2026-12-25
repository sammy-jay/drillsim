"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Award, BookA, Check, Clock, Flame, GraduationCap, Medal, Pencil, Play, Search, SquareStack, Star, Trophy } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import { COURSES, courseMinutes, lessonHref, PATHS, TOTALS } from "@/lib/learn/catalog";
import { badgesOf, courseProgress, examPassed, levelOf, nextUp, pathProgress, streak, useLearn, xpOf } from "@/lib/learn/progress";
import type { Level } from "@/lib/learn/types";
import { Bar, LevelChip, PathIcon, ProgressRing } from "./ui";

const LEVELS: ("All" | Level)[] = ["All", "Foundation", "Intermediate", "Advanced"];

export function LearnHome() {
  const { state, setName } = useLearn();
  const [q, setQ] = useState("");
  const [lvl, setLvl] = useState<"All" | Level>("All");
  const [editing, setEditing] = useState(false);

  const xp = xpOf(state);
  const lv = levelOf(xp);
  const st = streak(state.days);
  const up = nextUp(state);
  const badges = badgesOf(state);
  const examsPassed = COURSES.filter((c) => examPassed(state, c.id)).length;
  const minutesDone = COURSES.reduce(
    (s, c) => s + c.lessons.filter((l) => state.completed.includes(`${c.id}/${l.slug}`)).reduce((a, l) => a + l.minutes, 0),
    0,
  );

  const filter = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (c: (typeof COURSES)[number]) =>
      (lvl === "All" || c.level === lvl) &&
      (!s || `${c.title} ${c.summary} ${c.outcomes.join(" ")} ${c.lessons.map((l) => l.title).join(" ")}`.toLowerCase().includes(s));
  }, [q, lvl]);

  return (
    <div className="flex flex-col gap-8">
      {/* ------------ hero ------------ */}
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-panel surface-3d p-6 sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-accent-soft blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-[13px] text-ink-3">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditing(false);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    autoFocus
                    defaultValue={state.name}
                    onBlur={(e) => {
                      setName(e.target.value.trim().slice(0, 60));
                      setEditing(false);
                    }}
                    placeholder="Your name"
                    aria-label="Your name"
                    className="h-8 w-56 rounded-lg border border-line bg-panel-2 px-2.5 text-[13.5px] text-ink outline-none focus:border-accent"
                  />
                </form>
              ) : (
                <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1.5 hover:text-ink">
                  {state.name ? `Welcome back, ${state.name}` : "Welcome — add your name for certificates"}
                  <Pencil size={12} />
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
              <div className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-ink shadow-lg">
                <GraduationCap size={30} />
              </div>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Level {lv.level}</div>
                <div className="text-[26px] font-semibold leading-tight tracking-tight text-ink">{lv.title}</div>
                <div className="num text-[13px] text-ink-3">{xp.toLocaleString("en-US")} XP</div>
              </div>
            </div>
            <div className="mt-5 max-w-md">
              <Bar pct={lv.pct} className="h-2" />
              <div className="mt-1.5 text-[12.5px] text-ink-3">
                {lv.next ? (
                  <>
                    <span className="num text-ink">{lv.toNext}</span> XP to <span className="font-medium text-ink">{lv.next}</span>
                  </>
                ) : (
                  "Top level reached"
                )}
              </div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                [Flame, `${st}`, st === 1 ? "day streak" : "day streak"],
                [Check, `${state.completed.length}/${TOTALS.lessons}`, "lessons"],
                [Trophy, `${examsPassed}/${TOTALS.courses}`, "exams passed"],
                [Clock, `${Math.round(minutesDone / 60 * 10) / 10}`, "hours learned"],
              ].map(([Icon, v, k]) => {
                const I = Icon as typeof Flame;
                return (
                  <div key={k as string} className="rounded-xl border border-line bg-panel-2 px-3 py-2.5">
                    <I size={15} className="text-accent" />
                    <div className="num mt-1 text-[19px] font-semibold text-ink">{v as string}</div>
                    <div className="text-[11.5px] text-ink-3">{k as string}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {up ? (
            <Link
              href={lessonHref(up.course.id, up.lesson.slug)}
              className="group flex flex-1 flex-col justify-between rounded-2xl border border-accent-line bg-accent-soft p-6 transition hover:brightness-[1.03]"
            >
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">{state.completed.length === 0 ? "Start here" : up.resume ? "Resume" : "Up next"}</div>
                <div className="mt-2 text-[13px] text-ink-3">
                  {up.course.pathTitle} · {up.course.title}
                </div>
                <div className="mt-1 text-[21px] font-semibold leading-snug tracking-tight text-ink">{up.lesson.title}</div>
                <p className="mt-2 line-clamp-2 text-[14px] text-ink-2">{up.lesson.summary}</p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="num text-[12.5px] text-ink-3">{up.lesson.minutes} min</span>
                <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[14px] font-semibold text-accent-ink">
                  <Play size={15} fill="currentColor" /> {state.completed.length === 0 ? "Begin learning" : "Continue"}
                </span>
              </div>
            </Link>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-line bg-panel surface-3d p-6 text-center">
              <Trophy size={32} className="text-accent" />
              <div className="mt-2 text-[18px] font-semibold text-ink">Every lesson complete</div>
              <p className="text-[13.5px] text-ink-2">Pass the remaining course exams to earn all certificates.</p>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            {[
              ["/learn/glossary", BookA, "Glossary", "A–Z terms"],
              ["/learn/flashcards", SquareStack, "Flashcards", "Daily review"],
              ["/learn/certificates", Award, "Certificates", "Earned paths"],
            ].map(([href, Icon, t, s]) => {
              const I = Icon as typeof BookA;
              return (
                <Link key={href as string} href={href as string} className="rounded-xl border border-line bg-panel surface-3d p-3.5 transition hover:border-accent-line">
                  <I size={18} className="text-accent" />
                  <div className="mt-2 text-[13.5px] font-semibold text-ink">{t as string}</div>
                  <div className="text-[11.5px] text-ink-3">{s as string}</div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------ paths ------------ */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">Learning paths</h2>
          <span className="text-[12px] text-ink-3">
            {TOTALS.paths} paths · {TOTALS.courses} courses · {TOTALS.lessons} lessons · {Math.round(TOTALS.minutes / 60)} h
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PATHS.map((p, i) => {
            const pp = pathProgress(state, p.id);
            const lessons = p.courses.reduce((s, c) => s + c.lessons.length, 0);
            return (
              <a key={p.id} href={`#path-${p.id}`} className="group flex flex-col rounded-xl border border-line bg-panel surface-3d p-4 transition hover:-translate-y-0.5 hover:border-accent-line">
                <div className="flex items-start justify-between">
                  <span className="grid size-10 place-items-center rounded-lg bg-panel-2 text-accent ring-1 ring-inset ring-line">
                    <PathIcon icon={p.icon} size={19} />
                  </span>
                  {pp.complete ? (
                    <span className="flex items-center gap-1 rounded-md bg-[color-mix(in_oklab,var(--good)_14%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-good-ink">
                      <Medal size={12} /> Certified
                    </span>
                  ) : (
                    <span className="num text-[11px] font-semibold text-ink-3">PATH {i + 1}</span>
                  )}
                </div>
                <div className="mt-3 text-[15px] font-semibold tracking-tight text-ink">{p.title}</div>
                <div className="mt-0.5 line-clamp-2 flex-1 text-[12.5px] text-ink-3">{p.tagline}</div>
                <div className="mt-3 flex items-center justify-between text-[11.5px] text-ink-3">
                  <span>
                    {p.courses.length} course{p.courses.length > 1 ? "s" : ""} · {lessons} lessons
                  </span>
                  <span className="num">{Math.round(pp.pct * 100)}%</span>
                </div>
                <Bar pct={pp.pct} className="mt-1.5" />
              </a>
            );
          })}
        </div>
      </section>

      {/* ------------ curriculum ------------ */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">Curriculum</h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search courses and lessons…"
                aria-label="Search courses"
                className="h-9 w-[260px] rounded-lg border border-line bg-panel pl-8 pr-3 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-accent"
              />
            </label>
            <div className="flex rounded-lg border border-line bg-panel-2 p-0.5">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLvl(l)}
                  className={cn("rounded-md px-2.5 py-1 text-[12px] font-medium", lvl === l ? "bg-panel text-ink shadow-sm ring-1 ring-line" : "text-ink-3 hover:text-ink")}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-8">
          {PATHS.map((p, i) => {
            const courses = COURSES.filter((c) => c.pathId === p.id && filter(c));
            if (courses.length === 0) return null;
            return (
              <div key={p.id} id={`path-${p.id}`} className="scroll-mt-20">
                <div className="mb-3 flex items-start gap-3">
                  <span className="num grid size-8 shrink-0 place-items-center rounded-lg bg-panel-3 text-[12px] font-semibold text-ink-2">{i + 1}</span>
                  <div>
                    <h3 className="text-[18px] font-semibold tracking-tight text-ink">{p.title}</h3>
                    <p className="max-w-3xl text-[13.5px] text-ink-2">{p.description}</p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  {courses.map((c) => {
                    const cp = courseProgress(state, c.id);
                    const passed = examPassed(state, c.id);
                    return (
                      <Link key={c.id} href={`/learn/${c.id}`} className="group flex gap-4 rounded-xl border border-line bg-panel surface-3d p-4 transition hover:border-accent-line hover:shadow-md">
                        <ProgressRing pct={cp.pct} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <LevelChip level={c.level} />
                            {passed && (
                              <span className="flex items-center gap-1 rounded-md bg-[color-mix(in_oklab,var(--good)_14%,transparent)] px-1.5 py-0.5 text-[11px] font-semibold text-good-ink">
                                <Star size={11} /> Exam passed
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 text-[15px] font-semibold tracking-tight text-ink group-hover:text-accent">{c.title}</div>
                          <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-3">{c.summary}</p>
                          <div className="num mt-2 text-[11.5px] text-ink-3">
                            {c.lessons.length} lessons · {courseMinutes(c)} min · {cp.done}/{cp.total} done
                          </div>
                        </div>
                        <ArrowRight size={16} className="mt-1 shrink-0 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-accent" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ------------ badges ------------ */}
      <section>
        <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-ink-3">Badges</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {badges.map((b) => (
            <div key={b.id} className={cn("rounded-xl border px-3.5 py-3", b.earned ? "border-accent-line bg-accent-soft" : "border-line bg-panel opacity-60")}>
              <Medal size={18} className={b.earned ? "text-accent" : "text-ink-3"} />
              <div className="mt-1.5 text-[13px] font-semibold text-ink">{b.title}</div>
              <div className="text-[11.5px] text-ink-3">{b.desc}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
