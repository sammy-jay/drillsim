"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  FolderOpen,
  History,
  Lock,
  Mountain,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Ship,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { ENVS, STAGES, fmtMoney, type Env } from "@/lib/field/model";
import type { FieldRecord } from "@/lib/field/save";
import { readHistory, type Activity, type FieldIndex, type ProjectMeta, type Snapshot } from "@/lib/field/projects";
import { cn } from "@/components/ui/Panel";
import { Glass } from "./hud";

const ENV_ICON: Record<Env, typeof Mountain> = { onshore: Mountain, shallow: Ship, deep: Anchor };

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

const pad2 = (n: number) => String(n).padStart(2, "0");
/** Local calendar day, e.g. 2026-12-26. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromKey = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Monday of the week holding `d`. */
const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const dateLong = (d: Date) => d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function playTime(sec: number) {
  if (sec < 60) return sec > 0 ? "under a minute" : "not played yet";
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad2(m % 60)} min`;
}

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const KIND_TONE: Record<Activity["kind"], string> = {
  alarm: "text-[#ff8a8a]",
  warn: "text-[#ffc14d]",
  good: "text-[#7fe7a2]",
  info: "text-white/80",
  session: "text-[#8cc4ff]",
  milestone: "text-[#ffb27a]",
};
const KIND_DOT: Record<Activity["kind"], string> = {
  alarm: "bg-[#ff6b6b]",
  warn: "bg-[#ffc14d]",
  good: "bg-[#5fe08a]",
  info: "bg-white/40",
  session: "bg-[#5aa9ff]",
  milestone: "bg-[#ff9a5c]",
};

function stageLabel(p: Pick<ProjectMeta, "started" | "stageIndex" | "ended" | "letter" | "score">) {
  if (p.ended) return `Completed${p.letter ? ` · ${p.letter} ${p.score ?? ""}` : ""}`;
  if (!p.started) return "Not started";
  return `Phase ${p.stageIndex + 1}/7 · ${STAGES[p.stageIndex]?.title ?? ""}`;
}

/* ------------------------------------------------------------------ */
/* Projects hub                                                        */
/* ------------------------------------------------------------------ */

type Filter = "all" | "active" | "done";

export function ProjectsHub({
  index,
  env,
  onEnv,
  onCreate,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onActivity,
  records,
  demo,
}: {
  index: FieldIndex;
  env: Env;
  onEnv: (e: Env) => void;
  onCreate: (name: string, env: Env) => void;
  onOpen: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onActivity: () => void;
  records: Partial<Record<Env, FieldRecord>>;
  /** Guest demo: onshore only, no account. */
  demo?: boolean;
}) {
  const [name, setName] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const projects = useMemo(() => [...index.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [index.projects]);
  const shown = projects.filter((p) => (filter === "all" ? true : filter === "done" ? p.ended : !p.ended));
  const active = projects.filter((p) => !p.ended).length;
  const has = projects.length > 0;
  const defaultName = `${ENVS[env].name} campaign ${projects.filter((p) => p.env === env).length + 1}`;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-y-auto bg-gradient-to-t from-black/90 via-black/50 to-black/15 p-4 sm:p-8">
      <div className="pointer-events-auto mx-auto flex min-h-full w-full max-w-6xl flex-col justify-end">
        <div className="mb-1 text-[11px] font-semibold tracking-[0.2em] text-[#ff9a5c] uppercase">DrillSim · Field Life{demo ? " · demo" : ""}</div>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">From first seismic shot to last barrel.</h1>
        <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-white/70 sm:text-[15px]">
          Run whole oilfield campaigns in a live 3D scene: shoot the survey, plan and drill the wells, fish out what breaks, complete
          and produce. Keep as many projects going as you like, leave any of them part-way and pick it up later, or look back at how
          a project stood on any day.
        </p>
        {!demo && (
          <Link
            href="/training"
            className="mt-4 flex w-fit max-w-2xl items-center gap-3 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-2.5 text-[13px] text-white/80 backdrop-blur hover:border-[#ff7a33]/60 hover:bg-white/[0.08]"
          >
            <span className="rounded-md bg-[#ff7a33] px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#160a03] uppercase">Training</span>
            <span>
              <span className="font-semibold text-white">Walk the rig, hazard hunt, kick drill.</span> First-person and scored, with results for your company workspace.
            </span>
          </Link>
        )}

        <div className={cn("mt-6 grid gap-4", has && "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]")}>
          {has && (
            <section className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h2 className="text-[13px] font-semibold tracking-[0.12em] text-white/60 uppercase">
                  Your projects <span className="font-mono text-white/40">{projects.length}</span>
                </h2>
                <div className="flex rounded-lg bg-white/[0.06] p-0.5 text-[11.5px]">
                  {(
                    [
                      ["all", "All"],
                      ["active", `In progress ${active}`],
                      ["done", `Completed ${projects.length - active}`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={cn("rounded-md px-2 py-1 font-medium", filter === id ? "bg-white/15 text-white" : "text-white/55 hover:text-white")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onActivity}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-[12px] font-semibold text-white/85 backdrop-blur hover:border-white/30 hover:text-white"
                >
                  <CalendarDays className="size-3.5" /> Activity log
                </button>
              </div>
              <ul className="scroll-thin max-h-[46vh] space-y-2 overflow-y-auto pr-1">
                {shown.map((p) => (
                  <ProjectCard
                    key={p.id}
                    p={p}
                    last={index.last === p.id}
                    onOpen={() => onOpen(p.id)}
                    onRename={(n) => onRename(p.id, n)}
                    onDuplicate={() => onDuplicate(p.id)}
                    onDelete={() => onDelete(p.id)}
                    locked={demo && p.env !== "onshore"}
                  />
                ))}
                {shown.length === 0 && <li className="rounded-xl border border-white/10 bg-black/40 p-4 text-[13px] text-white/55">No projects here.</li>}
              </ul>
            </section>
          )}

          <section className="min-w-0">
            <h2 className="mb-2 text-[13px] font-semibold tracking-[0.12em] text-white/60 uppercase">{has ? "New project" : "Start your first project"}</h2>
            <div className={cn("grid gap-2", has ? "grid-cols-1" : "sm:grid-cols-3")}>
              {(Object.keys(ENVS) as Env[]).map((id) => {
                const e = ENVS[id];
                const Icon = ENV_ICON[id];
                const on = env === id;
                const best = records[id];
                const locked = demo && id !== "onshore";
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => !locked && onEnv(id)}
                    aria-disabled={locked}
                    className={cn(
                      "relative rounded-xl border text-left backdrop-blur-md transition",
                      has ? "p-3" : "p-4",
                      locked ? "cursor-not-allowed border-white/8 bg-black/35 opacity-60" : on ? "border-[#ff7a33] bg-[#ff7a33]/15 ring-1 ring-[#ff7a33]/50" : "border-white/12 bg-black/45 hover:border-white/30",
                    )}
                  >
                    {best && !locked && (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-md bg-black/40 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#ffd27a]" title={`${best.runs} campaign${best.runs === 1 ? "" : "s"} completed`}>
                        <Trophy className="size-3" /> {best.letter} · {best.score}
                      </div>
                    )}
                    {locked && (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-md bg-black/40 px-1.5 py-0.5 text-[10.5px] font-semibold text-white/70">
                        <Lock className="size-3" /> Free account
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Icon className={cn("size-5", on && !locked ? "text-[#ff9a5c]" : "text-white/70")} />
                      <div className="text-[15px] font-semibold text-white">{e.name}</div>
                      <div className="text-[12px] text-white/50">· {e.rig}</div>
                    </div>
                    {!has && <p className="mt-2 text-[12.5px] leading-snug text-white/75">{e.blurb}</p>}
                    <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px]">
                      <div>
                        <div className="text-white/45">Water</div>
                        <div className="font-mono text-white">{e.waterDepthFt ? `${e.waterDepthFt.toLocaleString("en-US")} ft` : "none"}</div>
                      </div>
                      <div>
                        <div className="text-white/45">Day rate</div>
                        <div className="font-mono text-white">{fmtMoney(e.dayRate)}</div>
                      </div>
                      <div>
                        <div className="text-white/45">Facility</div>
                        <div className="font-mono text-white">{e.facility}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onCreate(name || defaultName, env);
                setName("");
              }}
            >
              <label className="sr-only" htmlFor="fl-project-name">
                Project name
              </label>
              <input
                id="fl-project-name"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder={defaultName}
                className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-[14px] text-white placeholder:text-white/35 focus:border-[#ff7a33] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#ff7a33] px-5 text-[15px] font-semibold text-[#160a03] shadow-[0_8px_30px_rgba(255,122,51,0.35)] transition hover:bg-[#ff8c4d]"
              >
                {has ? <Plus className="size-4" /> : null}
                {has ? "Create project" : "Start the campaign"} {!has && <ArrowRight className="size-4" />}
              </button>
            </form>
            {demo && (
              <p className="mt-3 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12.5px] leading-snug text-white/70">
                You are playing as a guest: projects stay in this browser.{" "}
                <Link href="/register?next=/field" className="font-semibold text-[#ffb27a] underline-offset-2 hover:underline">
                  Create a free account
                </Link>{" "}
                to keep them on every device and unlock the jack-up and deepwater campaigns.
              </p>
            )}
            {!has && (
              <button type="button" onClick={onActivity} className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-white/55 hover:text-white">
                <CalendarDays className="size-3.5" /> Activity log
              </button>
            )}
          </section>
        </div>

        <div className="mt-4 text-[12px] text-white/50">
          Drag to orbit · scroll to zoom · right-drag to pan · <kbd className="rounded bg-white/10 px-1">Space</kbd> pause ·{" "}
          <kbd className="rounded bg-white/10 px-1">1–7</kbd> cameras · <kbd className="rounded bg-white/10 px-1">?</kbd> all shortcuts
        </div>
      </div>
    </div>
  );
}

function ProjectCard({
  p,
  last,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  locked,
}: {
  p: ProjectMeta;
  last: boolean;
  onOpen: () => void;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  locked?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p.name);
  const [confirm, setConfirm] = useState(false);
  const Icon = ENV_ICON[p.env];
  const progress = p.ended ? 1 : p.started ? (p.stageIndex + 0.5) / STAGES.length : 0;

  return (
    <li className={cn("rounded-xl border bg-black/50 p-3 backdrop-blur-md", last ? "border-[#ff7a33]/45" : "border-white/10")}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-white/[0.07]">
          <Icon className="size-4.5 text-[#ff9a5c]" />
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                onRename(draft);
                setEditing(false);
              }}
            >
              <input
                autoFocus
                value={draft}
                maxLength={60}
                aria-label="Project name"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
                className="h-8 min-w-0 flex-1 rounded-lg border border-white/20 bg-black/60 px-2 text-[13.5px] text-white focus:border-[#ff7a33] focus:outline-none"
              />
              <button type="submit" title="Save name" aria-label="Save name" className="grid size-8 place-items-center rounded-lg bg-white/10 hover:bg-white/20">
                <Check className="size-4" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <div className="truncate text-[14.5px] font-semibold text-white">{p.name}</div>
              {last && <span className="shrink-0 rounded bg-[#ff7a33]/20 px-1.5 py-px text-[10px] font-semibold text-[#ffb27a] uppercase">Last open</span>}
            </div>
          )}
          <div className="mt-0.5 text-[12px] text-white/60">
            {ENVS[p.env].name} · {stageLabel(p)}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
            <div className={cn("h-full rounded-full", p.ended ? "bg-[#5fe08a]" : "bg-[#ff7a33]")} style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-white/55">
            <span>Day {Math.floor(p.day)}</span>
            <span>{fmtMoney(p.cost)}</span>
            <span>
              {p.wells} well{p.wells === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              {playTime(p.playSec)}
            </span>
            <span>saved {ago(p.updatedAt)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={onOpen}
            disabled={locked}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold",
              locked ? "cursor-not-allowed bg-white/10 text-white/50" : p.ended ? "bg-white/12 text-white hover:bg-white/20" : "bg-[#1f9d4d] text-white hover:bg-[#25b058]",
            )}
          >
            {locked ? <Lock className="size-3.5" /> : p.ended ? <FolderOpen className="size-3.5" /> : <Play className="size-3.5" />}
            {p.ended ? "Open" : p.started ? "Resume" : "Start"}
          </button>
          {confirm ? (
            <div className="flex items-center gap-1 text-[11.5px]">
              <span className="text-white/70">Delete?</span>
              <button type="button" onClick={onDelete} className="rounded-md bg-[#d03b3b] px-2 py-1 font-semibold text-white">
                Yes
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="rounded-md bg-white/10 px-2 py-1 font-semibold text-white">
                No
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5">
              <IconBtn title="Rename" onClick={() => (setDraft(p.name), setEditing(true))}>
                <Pencil className="size-3.5" />
              </IconBtn>
              <IconBtn title="Duplicate" onClick={onDuplicate}>
                <Copy className="size-3.5" />
              </IconBtn>
              <IconBtn title="Delete" onClick={() => setConfirm(true)}>
                <Trash2 className="size-3.5" />
              </IconBtn>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className="grid size-7 place-items-center rounded-md text-white/55 hover:bg-white/10 hover:text-white">
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Activity log                                                        */
/* ------------------------------------------------------------------ */

type Entry = Activity & { project: ProjectMeta };

/**
 * Week-by-week log of everything done across projects. Pick a day to see what happened on it,
 * where each project stood by the end of it, and open any snapshot in 3D.
 */
export function ActivityView({
  index,
  focus,
  onClose,
  onView,
  canView,
}: {
  index: FieldIndex;
  /** Show one project only (opened from inside it). */
  focus?: string | null;
  onClose: () => void;
  onView: (project: ProjectMeta, snap: Snapshot) => void;
  /** Viewing snapshots needs the 3D scene: off in places where it can't be shown. */
  canView: boolean;
}) {
  const [only, setOnly] = useState<string | null>(focus ?? null);
  const [day, setDay] = useState(() => dayKey(new Date()));
  // Read once per opening: histories only change while a project is being played.
  const [data] = useState(() =>
    index.projects.map((p) => {
      const h = readHistory(p.id);
      return { project: p, log: h.log, snaps: h.snaps };
    }),
  );
  const projects = data.filter((d) => !only || d.project.id === only);

  const byDay = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const d of projects)
      for (const e of d.log) {
        const k = dayKey(new Date(e.at));
        const list = m.get(k) ?? [];
        list.push({ ...e, project: d.project });
        m.set(k, list);
      }
    for (const list of m.values()) list.sort((a, b) => b.at.localeCompare(a.at));
    return m;
  }, [projects]);

  const sel = fromKey(day);
  const start = weekStart(sel);
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const max = Math.max(1, ...week.map((d) => byDay.get(dayKey(d))?.length ?? 0));
  const todayKey = dayKey(new Date());
  const entries = byDay.get(day) ?? [];
  const endOfDay = addDays(sel, 1).toISOString();
  const playedSec = entries.reduce((s, e) => s + (e.sec ?? 0), 0);

  // Per project: what happened that day, and the newest snapshot taken by the end of it.
  const rows = projects
    .map((d) => {
      const list = entries.filter((e) => e.project.id === d.project.id);
      const upTo = d.snaps.filter((s) => s.at < endOfDay);
      const that = d.snaps.filter((s) => dayKey(new Date(s.at)) === day);
      return { ...d, list, state: upTo[upTo.length - 1] ?? null, that };
    })
    // Projects with something on that day; with one project picked, its state that day even if idle.
    .filter((r) => r.list.length > 0 || r.that.length > 0 || (only !== null && r.state !== null))
    .sort((a, b) => b.list.length - a.list.length);

  const busiest = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]))[0]?.[0] ?? null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-stretch justify-center p-2 sm:p-4">
      <Glass className="flex w-full max-w-5xl flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
          <History className="size-4.5 text-[#ff9a5c]" />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold">Activity log</div>
            <div className="text-[11.5px] text-white/55">Go back to any day to see what was done and where each project stood.</div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {index.projects.length > 1 && (
              <select
                value={only ?? ""}
                onChange={(e) => setOnly(e.target.value || null)}
                aria-label="Project"
                className="h-8 max-w-[220px] rounded-lg border border-white/15 bg-black/60 px-2 text-[12.5px] text-white"
              >
                <option value="">All projects</option>
                {index.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <button type="button" onClick={onClose} title="Close (Esc)" aria-label="Close" className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Week strip */}
        <div className="border-b border-white/10 px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button type="button" title="Previous week" aria-label="Previous week" onClick={() => setDay(dayKey(addDays(sel, -7)))} className="grid size-8 place-items-center rounded-lg bg-white/[0.06] hover:bg-white/15">
              <ChevronLeft className="size-4" />
            </button>
            <div className="text-[13px] font-semibold">
              {week[0].toLocaleDateString(undefined, { day: "numeric", month: "short" })} – {week[6].toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            </div>
            <button type="button" title="Next week" aria-label="Next week" onClick={() => setDay(dayKey(addDays(sel, 7)))} className="grid size-8 place-items-center rounded-lg bg-white/[0.06] hover:bg-white/15">
              <ChevronRight className="size-4" />
            </button>
            <button type="button" onClick={() => setDay(todayKey)} className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px] font-medium hover:bg-white/15">
              Today
            </button>
            {busiest && busiest !== day && (
              <button type="button" onClick={() => setDay(busiest)} className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px] font-medium hover:bg-white/15">
                Last active day
              </button>
            )}
            <label className="ml-auto flex items-center gap-1.5 text-[12px] text-white/60">
              Go to
              <input
                type="date"
                value={day}
                max={todayKey}
                onChange={(e) => e.target.value && setDay(e.target.value)}
                className="h-8 rounded-lg border border-white/15 bg-black/60 px-2 text-[12.5px] text-white [color-scheme:dark]"
              />
            </label>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {week.map((d) => {
              const k = dayKey(d);
              const n = byDay.get(k)?.length ?? 0;
              const on = k === day;
              const future = k > todayKey;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={future}
                  onClick={() => setDay(k)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center transition",
                    on ? "border-[#ff7a33] bg-[#ff7a33]/15" : "border-white/10 bg-white/[0.03] hover:border-white/25",
                    future && "cursor-default opacity-35",
                  )}
                >
                  <span className="text-[10.5px] font-semibold text-white/55 uppercase">{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                  <span className={cn("text-[15px] font-semibold", k === todayKey && "text-[#ff9a5c]")}>{d.getDate()}</span>
                  <span className="flex h-6 w-full items-end justify-center">
                    <span className={cn("w-3 rounded-sm", n ? "bg-[#ff7a33]" : "bg-white/10")} style={{ height: n ? `${Math.max(12, (n / max) * 100)}%` : "3px" }} />
                  </span>
                  <span className="font-mono text-[10px] text-white/50">{n || "·"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* The day */}
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-[16px] font-semibold">{dateLong(sel)}</h3>
            <span className="text-[12px] text-white/55">
              {entries.length} entr{entries.length === 1 ? "y" : "ies"}
              {rows.filter((r) => r.list.length).length > 1 && ` across ${rows.filter((r) => r.list.length).length} projects`}
              {playedSec > 0 && ` · ${playTime(playedSec)} played`}
            </span>
          </div>
          {index.projects.length === 0 && <p className="text-[13px] text-white/55">No projects yet. Start one and everything you do shows up here, day by day.</p>}
          {index.projects.length > 0 && rows.length === 0 && (
            <p className="text-[13px] text-white/55">Nothing happened on this day{only ? " in this project" : ""}. Pick another day above.</p>
          )}
          <div className="space-y-3">
            {rows.map((r) => {
              const Icon = ENV_ICON[r.project.env];
              return (
                <section key={r.project.id} className="rounded-xl border border-white/10 bg-white/[0.03]">
                  <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-3 py-2">
                    <Icon className="size-4 text-[#ff9a5c]" />
                    <div className="text-[13.5px] font-semibold">{r.project.name}</div>
                    <div className="text-[11.5px] text-white/50">{ENVS[r.project.env].name}</div>
                  </div>
                  {r.state ? (
                    <div className="flex flex-wrap items-center gap-3 border-b border-white/8 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-[10.5px] font-semibold tracking-wide text-white/45 uppercase">
                          {dayKey(new Date(r.state.at)) === day ? "By the end of the day" : `As of ${new Date(r.state.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
                        </div>
                        <div className="mt-0.5 text-[13px] font-semibold">
                          {STAGES.find((x) => x.id === r.state!.stage)?.title} · Day {Math.floor(r.state.day)} · {fmtMoney(r.state.cost)}
                        </div>
                        <div className="text-[11.5px] text-white/55">
                          {r.state.label} · {timeOf(r.state.at)}
                        </div>
                      </div>
                      {canView && (
                        <button
                          type="button"
                          onClick={() => onView(r.project, r.state!)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a33] px-3 py-2 text-[12.5px] font-semibold text-[#160a03] hover:bg-[#ff8c4d]"
                        >
                          <Eye className="size-3.5" /> View in 3D
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="border-b border-white/8 px-3 py-2 text-[12px] text-white/50">No snapshot of this project by then.</div>
                  )}
                  {r.that.length > 1 && canView && (
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-white/8 px-3 py-2">
                      <span className="text-[11px] text-white/45">Snapshots that day:</span>
                      {r.that.map((sn) => (
                        <button
                          key={sn.id}
                          type="button"
                          onClick={() => onView(r.project, sn)}
                          title={`View in 3D: ${sn.label}`}
                          className="max-w-[16rem] truncate rounded-md bg-white/[0.07] px-2 py-1 text-left text-[11px] text-white/80 hover:bg-white/15"
                        >
                          <span className="font-mono">{timeOf(sn.at)}</span> · {STAGES.find((x) => x.id === sn.stage)?.short} day {Math.floor(sn.day)}
                          {sn.reason === "milestone" && <span className="text-white/55"> · {sn.label}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  {r.list.length > 0 && (
                    <ol className="space-y-1 px-3 py-2">
                      {r.list.map((e, i) => (
                        <li key={i} className="flex gap-2.5 text-[12.5px] leading-snug">
                          <span className="w-11 shrink-0 font-mono text-[11px] text-white/45">{timeOf(e.at)}</span>
                          <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", KIND_DOT[e.kind])} />
                          <span className={cn("min-w-0 flex-1", KIND_TONE[e.kind])}>{e.text}</span>
                          {e.sim && <span className="shrink-0 font-mono text-[10.5px] text-white/40">{e.sim}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      </Glass>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Viewing an earlier state                                            */
/* ------------------------------------------------------------------ */

export function PastBanner({ snap, project, onBack, onRewind }: { snap: Snapshot; project: string; onBack: () => void; onRewind: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex justify-center">
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-[#5aa9ff]/40 bg-[#0b1626]/90 px-3 py-2 text-[12.5px] shadow-lg backdrop-blur">
        <History className="size-4 text-[#8cc4ff]" />
        <div className="leading-tight">
          <div className="font-semibold text-white">
            Looking back · {new Date(snap.at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </div>
          <div className="text-[11px] text-white/60">
            {project} · {snap.label} · read only
          </div>
        </div>
        {confirm ? (
          <>
            <span className="text-[11.5px] text-white/75">Continue the project from here? Later progress stays in the log.</span>
            <button type="button" onClick={onRewind} className="rounded-lg bg-[#d97a2b] px-2.5 py-1.5 font-semibold text-white">
              Rewind
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="rounded-lg bg-white/10 px-2.5 py-1.5 font-semibold text-white">
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 font-semibold text-white hover:bg-white/20">
              <RotateCcw className="size-3.5" /> Rewind to here
            </button>
            <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f7fd6] px-2.5 py-1.5 font-semibold text-white hover:bg-[#3a8ce6]">
              <Play className="size-3.5" /> Back to now
            </button>
          </>
        )}
      </div>
    </div>
  );
}
