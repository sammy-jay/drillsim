"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Activity,
  Anchor,
  ArrowRight,
  Camera,
  Check,
  Circle,
  Crosshair,
  Drill,
  Eye,
  EyeOff,
  Factory,
  Gauge,
  LoaderCircle,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Mountain,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ScanLine,
  Ship,
  Siren,
  Sun,
  Tag,
} from "lucide-react";
import {
  ENVS,
  RESERVOIR,
  SECTIONS,
  STAGES,
  TASK,
  TD,
  advanceStage,
  canStart,
  fmtK,
  fmtMM,
  fmtMoney,
  formationAt,
  grade,
  mdOf,
  pick,
  ppAt,
  setOnBottom,
  stageComplete,
  stageIndex,
  stageTasks,
  startTask,
  testRate,
  weakPoint,
  FieldStore,
  type Env,
  type FieldState,
} from "@/lib/field/model";
import { cn } from "@/components/ui/Panel";
import type { CameraId, World } from "./engine/World";
import { Glass, HudTitle, LogPanel, MudWindow, ProdChart, Readout, SeismicPanel } from "./hud";

const ENV_ICON: Record<Env, typeof Mountain> = { onshore: Mountain, shallow: Ship, deep: Anchor };

const CAMERAS: { id: CameraId; label: string; key: string; icon: typeof Camera }[] = [
  { id: "overview", label: "Overview", key: "1", icon: Camera },
  { id: "rig", label: "Rig floor", key: "2", icon: Drill },
  { id: "section", label: "Cross-section", key: "3", icon: ScanLine },
  { id: "bit", label: "Follow bit", key: "4", icon: Crosshair },
  { id: "facility", label: "Facility", key: "5", icon: Factory },
  { id: "subsea", label: "Wellhead / seabed", key: "6", icon: Anchor },
  { id: "survey", label: "Aerial", key: "7", icon: Radar },
];

/* ------------------------------------------------------------------ */
/* Small controls                                                      */
/* ------------------------------------------------------------------ */

function HudButton({
  children,
  onClick,
  active,
  disabled,
  title,
  tone = "default",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  tone?: "default" | "accent" | "alarm" | "good";
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition select-none disabled:cursor-not-allowed disabled:opacity-35",
        tone === "accent" && "bg-[#ff7a33] text-[#160a03] hover:bg-[#ff8c4d]",
        tone === "alarm" && "animate-pulse bg-[#d03b3b] text-white hover:bg-[#e04848]",
        tone === "good" && "bg-[#1f9d4d] text-white hover:bg-[#25b058]",
        tone === "default" && (active ? "bg-white/18 text-white ring-1 ring-white/25" : "bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white"),
        className,
      )}
    >
      {children}
    </button>
  );
}

function HudSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={cn("block", disabled && "opacity-40")}>
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="font-medium text-white/65">{label}</span>
        <span className="font-mono font-semibold text-white tabular-nums">
          {step < 1 ? value.toFixed(1) : Math.round(value)} <span className="text-white/45">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer accent-[#ff7a33]"
      />
      {hint && <div className="mt-0.5 text-[10.5px] text-white/45">{hint}</div>}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Intro                                                               */
/* ------------------------------------------------------------------ */

function Intro({ env, onEnv, onStart }: { env: Env; onEnv: (e: Env) => void; onStart: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/35 to-black/10 p-4 sm:p-8">
      <div className="pointer-events-auto mx-auto w-full max-w-5xl">
        <div className="mb-1 text-[11px] font-semibold tracking-[0.2em] text-[#ff9a5c] uppercase">DrillSim · Field Life</div>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">From first seismic shot to last barrel.</h1>
        <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-white/70 sm:text-[15px]">
          Run a whole oilfield campaign in a live 3D scene. Shoot the survey, map the trap and plan the well. Then mobilise the
          rig, drill through overpressure, log the discovery, complete the well and bring it on stream through the production
          facility. Every decision costs days and dollars.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {(Object.keys(ENVS) as Env[]).map((id) => {
            const e = ENVS[id];
            const Icon = ENV_ICON[id];
            const on = env === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onEnv(id)}
                className={cn(
                  "rounded-xl border p-4 text-left backdrop-blur-md transition",
                  on ? "border-[#ff7a33] bg-[#ff7a33]/15 ring-1 ring-[#ff7a33]/50" : "border-white/12 bg-black/45 hover:border-white/30",
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon className={cn("size-5", on ? "text-[#ff9a5c]" : "text-white/70")} />
                  <div className="text-[15px] font-semibold text-white">{e.name}</div>
                </div>
                <div className="mt-1 text-[12px] text-white/60">{e.rig}</div>
                <p className="mt-2 text-[12.5px] leading-snug text-white/75">{e.blurb}</p>
                <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px]">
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
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a33] px-5 py-3 text-[15px] font-semibold text-[#160a03] shadow-[0_8px_30px_rgba(255,122,51,0.35)] transition hover:bg-[#ff8c4d]"
          >
            Start the campaign <ArrowRight className="size-4" />
          </button>
          <div className="text-[12px] text-white/55">
            Drag to orbit · scroll to zoom · right-drag to pan · <kbd className="rounded bg-white/10 px-1">Space</kbd> pause ·{" "}
            <kbd className="rounded bg-white/10 px-1">1–7</kbd> cameras · <kbd className="rounded bg-white/10 px-1">X</kbd> x-ray
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mission panel                                                       */
/* ------------------------------------------------------------------ */

function Mission({ s, act }: { s: FieldState; act: (fn: (s: FieldState) => void) => void }) {
  const stage = STAGES[stageIndex(s.stage)];
  const tasks = stageTasks(s.stage, s.env);
  const next = tasks.find((t) => !s.done[t.id]);
  const running = s.task ? TASK[s.task.id] : null;
  const focus = running ?? next ?? null;
  const complete = stageComplete(s);
  const nextStage = STAGES[stageIndex(s.stage) + 1];
  const drillTasks = s.stage === "drill";

  return (
    <Glass className="flex max-h-full min-h-0 flex-col">
      <HudTitle right={<span className="font-mono text-[10.5px] text-white/45">{stageIndex(s.stage) + 1} / 7</span>}>Phase</HudTitle>
      <div className="px-3">
        <div className="text-[18px] leading-tight font-semibold text-white">{stage.title}</div>
        <p className="mt-1 text-[12.5px] leading-snug text-white/65">{stage.summary}</p>
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!drillTasks && (
          <ol className="space-y-1">
            {tasks.map((t) => {
              const isDone = Boolean(s.done[t.id]);
              const isRun = s.task?.id === t.id;
              const isNext = !isRun && next?.id === t.id;
              return (
                <li
                  key={t.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px]",
                    isRun ? "bg-[#ff7a33]/15 text-white" : isNext ? "bg-white/[0.06] text-white" : isDone ? "text-white/55" : "text-white/35",
                  )}
                >
                  {isDone ? (
                    <Check className="size-3.5 shrink-0 text-[#5fe08a]" />
                  ) : isRun ? (
                    <LoaderCircle className="size-3.5 shrink-0 animate-spin text-[#ff9a5c]" />
                  ) : isNext ? (
                    <Circle className="size-3.5 shrink-0 text-[#ff9a5c]" />
                  ) : (
                    <Lock className="size-3 shrink-0" />
                  )}
                  <span className="truncate">{pick(t.title, s.env)}</span>
                </li>
              );
            })}
          </ol>
        )}
        {drillTasks && <DrillPlan s={s} />}

        {focus && (
          <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[13px] font-semibold text-white">{pick(focus.title, s.env)}</div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/72">{pick(focus.desc, s.env)}</p>
            {s.task && s.task.id === focus.id ? (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#ff7a33]" style={{ width: `${Math.min(1, s.task.t / s.task.dur) * 100}%` }} />
                </div>
                <div className="mt-1 text-[11px] text-white/45">In progress…</div>
              </div>
            ) : (
              !focus.dynamic && (
                <HudButton tone="accent" className="mt-3 w-full py-2" onClick={() => act((x) => startTask(x, focus.id))} disabled={!canStart(s, focus.id).ok}>
                  {pick(focus.button, s.env)} <ArrowRight className="size-3.5" />
                </HudButton>
              )
            )}
          </div>
        )}

        {complete && nextStage && !s.task && (
          <HudButton tone="good" className="mt-3 w-full py-2" onClick={() => act((x) => advanceStage(x))}>
            Proceed to {nextStage.title.toLowerCase()} <ArrowRight className="size-3.5" />
          </HudButton>
        )}
      </div>
    </Glass>
  );
}

function DrillPlan({ s }: { s: FieldState }) {
  const d = s.drill;
  return (
    <div className="space-y-1">
      {SECTIONS.map((sec, i) => {
        const doneSec = d.casingSet > i;
        const cur = d.section === i && !doneSec;
        const from = i === 0 ? 0 : SECTIONS[i - 1].to;
        const prog = doneSec ? 1 : cur ? (d.depth - from) / (sec.to - from) : 0;
        return (
          <div key={sec.id} className={cn("rounded-lg px-2 py-1.5", cur ? "bg-white/[0.07]" : "")}>
            <div className="flex items-center gap-2 text-[12.5px]">
              {doneSec ? <Check className="size-3.5 text-[#5fe08a]" /> : cur ? <Drill className="size-3.5 text-[#ff9a5c]" /> : <Lock className="size-3 text-white/35" />}
              <span className={cn(doneSec ? "text-white/60" : cur ? "text-white" : "text-white/40")}>
                {sec.holeLabel} {sec.name} → {sec.casing}
              </span>
              <span className="ml-auto font-mono text-[11px] text-white/45">{sec.to.toLocaleString("en-US")} ft</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#ff7a33]" style={{ width: `${Math.max(0, Math.min(1, prog)) * 100}%` }} />
            </div>
            {cur && (
              <div className="mt-1 text-[11px] text-white/50">
                Flow ≥ {sec.minFlow} gpm to clean the hole · plan MW {sec.mwRange[0]}–{sec.mwRange[1]} ppg
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Instruments per phase                                               */
/* ------------------------------------------------------------------ */

function Instruments({ s, version, act }: { s: FieldState; version: number; act: (fn: (s: FieldState) => void) => void }) {
  const env = ENVS[s.env];
  switch (s.stage) {
    case "survey":
    case "plan":
      return (
        <>
          <Glass>
            <HudTitle right={<Radar className="size-3.5 text-white/40" />}>Seismic section · inline through the crest</HudTitle>
            <div className="px-3 pb-3">
              <SeismicPanel s={s} version={version} />
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Readout label="Survey cost" value={fmtMoney(env.surveyCost)} />
                <Readout label="Prospect STOIIP" value={s.done.interpret ? `${fmtMM(env.stoiip)}` : "—"} unit={s.done.interpret ? "stb" : undefined} />
              </div>
            </div>
          </Glass>
          {s.stage === "plan" && (
            <Glass>
              <HudTitle>Casing & mud plan</HudTitle>
              <div className="px-3 pb-3">
                {s.done.design ? (
                  <>
                    <MudWindow s={s} version={version} />
                    <table className="mt-2 w-full text-[11.5px]">
                      <tbody>
                        {SECTIONS.map((sec) => (
                          <tr key={sec.id} className="border-t border-white/8">
                            <td className="py-1 text-white/70">{sec.holeLabel} hole</td>
                            <td className="py-1 text-white">{sec.casing}</td>
                            <td className="py-1 text-right font-mono text-white/70">{sec.to.toLocaleString("en-US")} ft</td>
                            <td className="py-1 text-right font-mono text-white/70">
                              {sec.mwRange[0]}–{sec.mwRange[1]}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <p className="text-[12px] text-white/55">The pore-pressure / fracture-gradient window and the casing seats appear once the well is designed.</p>
                )}
              </div>
            </Glass>
          )}
        </>
      );
    case "rigup":
      return (
        <Glass>
          <HudTitle right={<Gauge className="size-3.5 text-white/40" />}>Rig & location</HudTitle>
          <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
            <Readout label="Rig" value={env.rig.replace("Independent-leg ", "")} />
            <Readout label="Day rate" value={fmtMoney(env.dayRate)} />
            <Readout label="Water depth" value={env.waterDepthFt ? env.waterDepthFt.toLocaleString("en-US") : "0"} unit="ft" />
            <Readout label="RKB → mudline" value={env.rkbFt.toLocaleString("en-US")} unit="ft" />
            <Readout label="Planned TD" value={(TD + env.rkbFt).toLocaleString("en-US")} unit="ft MD" />
            <Readout label="Target" value={`${RESERVOIR.top.toLocaleString("en-US")}`} unit="ft BML" />
          </div>
        </Glass>
      );
    case "drill":
      return <DrillInstruments s={s} version={version} act={act} />;
    case "evaluate":
    case "complete":
      return (
        <>
          <Glass>
            <HudTitle right={<Activity className="size-3.5 text-white/40" />}>Wireline logs · 7,000 ft to TD</HudTitle>
            <div className="px-3 pb-3">
              <LogPanel s={s} version={version} />
            </div>
          </Glass>
          <Glass>
            <HudTitle>Reservoir</HudTitle>
            <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
              <Readout label="Gas cap" value={s.done.petro ? `${RESERVOIR.goc - RESERVOIR.top}` : "—"} unit="ft" />
              <Readout label="Oil column" value={s.done.petro ? `${RESERVOIR.owc - RESERVOIR.goc}` : "—"} unit="ft" tone={s.done.petro ? "good" : "default"} />
              <Readout label="Pore pressure" value={ppAt(RESERVOIR.perfTop).toFixed(1)} unit="ppg" />
              <Readout label="Test rate" value={s.done.test ? fmtK(testRate(s)) : "—"} unit={s.done.test ? "bopd" : undefined} tone={s.done.test ? "good" : "default"} />
              {s.stage === "complete" && (
                <>
                  <Readout label="Perforations" value={s.done.perforate ? `${RESERVOIR.perfTop}–${RESERVOIR.perfBase}` : "—"} unit={s.done.perforate ? "ft" : undefined} />
                  <Readout label="Well cost" value={fmtMoney(s.cost)} />
                </>
              )}
            </div>
          </Glass>
        </>
      );
    case "produce":
      return <ProdInstruments s={s} version={version} act={act} />;
  }
}

function DrillInstruments({ s, version, act }: { s: FieldState; version: number; act: (fn: (s: FieldState) => void) => void }) {
  const d = s.drill;
  const sec = SECTIONS[d.section];
  const f = formationAt(d.depth);
  const pp = ppAt(d.depth);
  const weak = weakPoint(d);
  const gain = d.pit - 600;
  const busy = Boolean(s.task);
  const drilling = d.status === "drilling";
  const caseId = `case-${d.section}`;
  const canCase = canStart(s, caseId).ok;
  const dyn = ["shutin", "kill", "lcm", "trip", "free"].filter((id) => canStart(s, id).ok);
  const set = (fn: (x: FieldState) => void) => act(fn);
  const done = d.status === "done";
  return (
    <>
      <Glass>
        <HudTitle right={<span className="font-mono text-[10.5px] text-white/50">{f.name}</span>}>Driller&apos;s console</HudTitle>
        <div className="grid grid-cols-3 gap-1.5 px-3">
          <Readout label="Depth" value={Math.round(mdOf(s)).toLocaleString("en-US")} unit="ft MD" />
          <Readout label="ROP" value={d.rop.toFixed(0)} unit="ft/h" tone={drilling ? "good" : "default"} />
          <Readout label="Bit wear" value={`${Math.round(d.bitWear * 100)}%`} tone={d.bitWear > 0.7 ? "alarm" : d.bitWear > 0.45 ? "warn" : "default"} bar={d.bitWear} />
          <Readout label="Torque" value={d.torque.toFixed(1)} unit="kft·lb" tone={d.status === "stuck" ? "alarm" : d.cuttings > 0.6 ? "warn" : "default"} />
          <Readout label="SPP" value={Math.round(d.spp).toLocaleString("en-US")} unit="psi" />
          <Readout label="Hookload" value={Math.round(d.hookload).toString()} unit="klb" />
          <Readout label="MW / ECD" value={`${d.mw.toFixed(1)}/${d.ecd.toFixed(2)}`} unit="ppg" tone={d.ecd > weak ? "alarm" : d.mw < pp ? "warn" : "default"} />
          <Readout label="Pit gain" value={`${gain >= 0 ? "+" : ""}${gain.toFixed(1)}`} unit="bbl" tone={d.kick ? "alarm" : d.losing ? "warn" : "default"} />
          <Readout label="Cuttings bed" value={`${Math.round(d.cuttings * 100)}%`} tone={d.cuttings > 0.75 ? "alarm" : d.cuttings > 0.45 ? "warn" : "default"} bar={d.cuttings} />
        </div>
        <div className="px-3 pt-2 pb-3">
          <div className="mb-1 flex justify-between text-[10.5px] text-white/50">
            <span>Mud window · PP {pp.toFixed(1)} · shoe FG {weak.toFixed(1)} ppg</span>
          </div>
          <MudWindow s={s} version={version} />
        </div>
      </Glass>
      <Glass>
        <HudTitle>Controls</HudTitle>
        <div className="space-y-2.5 px-3 pb-3">
          <HudSlider label="Weight on bit" value={d.wob} min={0} max={50} step={1} unit="klbf" onChange={(v) => set((x) => void (x.drill.wob = v))} disabled={done} />
          <HudSlider label="Rotary speed" value={d.rpm} min={0} max={200} step={5} unit="rpm" onChange={(v) => set((x) => void (x.drill.rpm = v))} disabled={done} />
          <HudSlider
            label="Flow rate"
            value={d.flow}
            min={0}
            max={1100}
            step={10}
            unit="gpm"
            onChange={(v) => set((x) => void (x.drill.flow = v))}
            disabled={done || d.status === "shut-in"}
            hint={d.flow < sec.minFlow ? <span className="text-[#ffc14d]">Below {sec.minFlow} gpm: cuttings will build up</span> : undefined}
          />
          <HudSlider
            label="Mud weight (target)"
            value={d.mwTarget}
            min={8.5}
            max={14}
            step={0.1}
            unit="ppg"
            onChange={(v) => set((x) => void (x.drill.mwTarget = v))}
            disabled={done}
            hint={Math.abs(d.mwTarget - d.mw) > 0.05 ? `Conditioning the system: ${d.mw.toFixed(2)} → ${d.mwTarget.toFixed(1)} ppg` : undefined}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {!done && (
              <HudButton
                tone={drilling ? "default" : "accent"}
                active={drilling}
                className="flex-1 py-2"
                disabled={busy || (d.status !== "drilling" && d.status !== "off-bottom")}
                onClick={() => set((x) => setOnBottom(x, x.drill.status !== "drilling"))}
              >
                {drilling ? (
                  <>
                    <Pause className="size-3.5" /> Pick up off bottom
                  </>
                ) : (
                  <>
                    <Drill className="size-3.5" /> Drill ahead
                  </>
                )}
              </HudButton>
            )}
            {canCase && (
              <HudButton tone="good" className="flex-1 py-2" onClick={() => set((x) => startTask(x, caseId))}>
                Run {sec.casing} casing & cement
              </HudButton>
            )}
          </div>
          {dyn.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {dyn.map((id) => (
                <HudButton
                  key={id}
                  tone={id === "shutin" || id === "free" ? "alarm" : "accent"}
                  className="flex-1 py-2"
                  onClick={() => set((x) => startTask(x, id))}
                  title={pick(TASK[id].desc, s.env)}
                >
                  {pick(TASK[id].button, s.env)}
                </HudButton>
              ))}
            </div>
          )}
        </div>
      </Glass>
    </>
  );
}

function ProdInstruments({ s, version, act }: { s: FieldState; version: number; act: (fn: (s: FieldState) => void) => void }) {
  const p = s.prod;
  const env = ENVS[s.env];
  const espOk = canStart(s, "esp").ok;
  return (
    <>
      <Glass>
        <HudTitle right={<Factory className="size-3.5 text-white/40" />}>{env.facilityName}</HudTitle>
        <div className="grid grid-cols-3 gap-1.5 px-3">
          <Readout label="Oil" value={fmtK(p.oil)} unit="bopd" tone={p.online && p.oil > 0 ? "good" : "default"} bar={p.oil / env.oilCap} />
          <Readout label="Water cut" value={`${Math.round(p.wc * 100)}%`} tone={p.wc > 0.6 ? "warn" : "default"} bar={p.wc} />
          <Readout label="Gas" value={p.gas.toFixed(1)} unit="MMscf/d" />
          <Readout label="Reservoir P" value={Math.round(p.pr).toLocaleString("en-US")} unit="psi" />
          <Readout label="BHP flowing" value={Math.round(p.pwf).toLocaleString("en-US")} unit="psi" />
          <Readout label="GOR" value={Math.round(p.gor).toString()} unit="scf/bbl" />
          <Readout label="Cum. oil" value={fmtMM(p.cumOil)} unit="bbl" />
          <Readout label="Storage" value={`${Math.round((p.tank / env.storageBbl) * 100)}%`} bar={p.tank / env.storageBbl} />
          <Readout label="Cash" value={fmtMoney(p.cash)} tone={p.cash >= 0 ? "good" : "warn"} />
        </div>
        <div className="px-3 pt-2 pb-3">
          <ProdChart s={s} version={version} />
        </div>
      </Glass>
      <Glass>
        <HudTitle>Production controls</HudTitle>
        <div className="space-y-2.5 px-3 pb-3">
          <HudSlider
            label="Choke opening"
            value={p.choke}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => act((x) => void (x.prod.choke = v))}
            disabled={!p.online || p.ended}
            hint="Opening the choke drops the flowing pressure and raises the rate, but drains pressure and pulls water in sooner."
          />
          <HudSlider label="Oil price" value={p.price} min={30} max={130} step={1} unit="$/bbl" onChange={(v) => act((x) => void (x.prod.price = v))} disabled={p.ended} />
          <div className="flex gap-1.5">
            {espOk && (
              <HudButton tone={p.dead ? "alarm" : "accent"} className="flex-1 py-2" onClick={() => act((x) => startTask(x, "esp"))}>
                Install ESP ({fmtMoney(env.espCost)})
              </HudButton>
            )}
            {p.espInstalled && !p.ended && (
              <HudButton active={p.esp} className="flex-1 py-2" onClick={() => act((x) => void (x.prod.esp = !x.prod.esp))}>
                ESP {p.esp ? "running" : "stopped"}
              </HudButton>
            )}
          </div>
          {p.paybackDay !== null && <div className="text-[11.5px] text-[#5fe08a]">Paid back after {Math.round(p.paybackDay)} days on stream.</div>}
        </div>
      </Glass>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Alarm & summary                                                     */
/* ------------------------------------------------------------------ */

function alarmOf(s: FieldState): { text: string; tone: "alarm" | "warn" } | null {
  const d = s.drill;
  if (s.stage === "drill") {
    if (d.kick && d.status !== "shut-in") return { text: "KICK — the well is flowing. Shut it in now.", tone: "alarm" };
    if (d.status === "shut-in") return { text: "Well shut in on the BOP. Circulate the kick out and kill the well.", tone: "warn" };
    if (d.status === "stuck") return { text: "STUCK PIPE — work the string free.", tone: "alarm" };
    if (d.losing) return { text: `LOSSES — ${Math.round(d.lossRate)} bbl/h into the formation. Cut flow or pump LCM.`, tone: "alarm" };
    if (d.status === "section-td") return { text: `Section TD. Run the ${SECTIONS[d.section].casing} casing.`, tone: "warn" };
  }
  if (s.stage === "produce" && s.prod.dead) return { text: "The well has died. Install an ESP to lift it.", tone: "alarm" };
  return null;
}

function Summary({ s, onRestart }: { s: FieldState; onRestart: () => void }) {
  const g = grade(s);
  const p = s.prod;
  const env = ENVS[s.env];
  const npv = p.cash;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <Glass className="w-full max-w-xl p-6">
        <div className="text-[11px] font-semibold tracking-[0.2em] text-[#ff9a5c] uppercase">Field life complete · {env.name}</div>
        <div className="mt-2 flex items-end gap-4">
          <div className="text-6xl font-semibold text-white">{g.letter}</div>
          <div className="pb-2 text-[14px] text-white/70">Score {g.score} / 100</div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Readout label="Ultimate recovery" value={fmtMM(p.cumOil)} unit="bbl" tone="good" />
          <Readout label="Recovery factor" value={`${((p.cumOil / env.stoiip) * 100).toFixed(0)}%`} />
          <Readout label="Field life" value={(p.day / 365).toFixed(1)} unit="years" />
          <Readout label="Capex" value={fmtMoney(p.capex)} />
          <Readout label="Net cash" value={fmtMoney(npv)} tone={npv >= 0 ? "good" : "alarm"} />
          <Readout label="Payback" value={p.paybackDay === null ? "never" : `${Math.round(p.paybackDay)} d`} />
          <Readout label="Kicks" value={String(s.drill.kicks)} tone={s.drill.kicks ? "warn" : "good"} />
          <Readout label="Incidents" value={String(s.drill.incidents)} tone={s.drill.incidents ? "alarm" : "good"} />
          <Readout label="NPT" value={s.npt.toFixed(1)} unit="days" />
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-white/70">
          {s.drill.incidents
            ? "A well-control incident cost days and money. Watch for drilling breaks and pit gain, and weight up before the reservoir."
            : s.drill.kicks
              ? "The kick was handled, but the best crews weight up when ROP jumps in the transition zone."
              : "Clean well: no kicks taken. "}
          {p.paybackDay === null ? " The project never paid back. Try more aggressive choke management or a cheaper environment." : ""}
        </p>
        <div className="mt-5 flex gap-2">
          <HudButton tone="accent" className="px-4 py-2" onClick={onRestart}>
            <RotateCcw className="size-3.5" /> Run another field
          </HudButton>
        </div>
      </Glass>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

export function FieldSimApp() {
  const [store] = useState(() => new FieldStore("onshore"));
  const version = useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const s = store.state;
  const rootRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<World | null>(null);
  const [xray, setXray] = useState<boolean | null>(null);
  const [night, setNight] = useState(false);
  const [labels, setLabels] = useState(true);
  const [full, setFull] = useState(false);
  const [cam, setCam] = useState<{ id: CameraId; n: number } | null>(null);
  const [panel, setPanel] = useState<"mission" | "instruments" | null>("mission");
  const [loadError, setLoadError] = useState<string | null>(null);
  const optsRef = useRef({ xray, night, labels });

  const act = useCallback((fn: (x: FieldState) => void) => store.act(fn), [store]);
  const env = s.env;

  // Build the 3D world for the chosen environment and run the frame loop.
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    let world: World | null = null;
    let raf = 0;
    let last = performance.now();
    let cancelled = false;
    import("./engine/World")
      .then(({ World }) => {
        if (cancelled) return;
        try {
          world = new World(el, env);
        } catch (e) {
          setLoadError(e instanceof Error ? e.message : "WebGL is not available.");
          return;
        }
        world.opts = { ...optsRef.current };
        worldRef.current = world;
        const loop = (now: number) => {
          const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
          last = now;
          store.tick(dt);
          world!.update(store.state, dt);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => setLoadError("The 3D engine failed to load."));
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      world?.dispose();
      worldRef.current = null;
    };
  }, [env, store]);

  useEffect(() => {
    optsRef.current = { xray, night, labels };
    if (worldRef.current) worldRef.current.opts = { xray, night, labels };
  }, [xray, night, labels]);

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const goCam = useCallback(
    (id: CameraId) => {
      worldRef.current?.goTo(id, store.state);
      setCam({ id, n: store.state.view.n });
    },
    [store],
  );

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.();
  }, []);

  const start = useCallback(() => {
    store.act((x) => {
      x.started = true;
    });
    setCam(null);
  }, [store]);

  const restart = useCallback(() => {
    store.reset(store.state.env);
    setCam(null);
    setXray(null);
  }, [store]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = store.state;
      if (e.code === "Space") {
        if (!st.started) return;
        e.preventDefault();
        store.act((x) => void (x.paused = !x.paused));
        return;
      }
      const c = CAMERAS.find((x) => x.key === e.key);
      if (c) return goCam(c.id);
      const k = e.key.toLowerCase();
      if (k === "x") setXray((v) => (v === null ? !(worldRef.current?.cameraMode === "rig" || worldRef.current?.cameraMode === "facility") : !v));
      else if (k === "l") setLabels((v) => !v);
      else if (k === "n") setNight((v) => !v);
      else if (k === "f") toggleFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, goCam, toggleFull]);

  const activeCam = cam && cam.n === s.view.n ? cam.id : s.view.id;
  const autoXray = activeCam !== "rig" && activeCam !== "facility";
  const xrayOn = xray ?? autoXray;
  const alarm = s.started ? alarmOf(s) : null;
  const si = stageIndex(s.stage);

  return (
    <div ref={rootRef} className="relative h-[calc(100dvh-57px)] min-h-[560px] overflow-hidden bg-[#06080b] text-white lg:h-dvh">
      <div ref={viewRef} className="absolute inset-0" />
      {loadError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6">
          <Glass className="max-w-md p-5 text-[14px]">
            <div className="font-semibold">The 3D scene could not start</div>
            <p className="mt-1 text-white/65">{loadError} Field Life needs a browser with WebGL enabled.</p>
          </Glass>
        </div>
      )}

      {!s.started && <Intro env={env} onEnv={(e) => store.reset(e)} onStart={start} />}

      {s.started && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-2 p-2 sm:p-3">
          {/* Top bar */}
          <div className="flex flex-wrap items-start gap-2">
            <Glass className="flex items-center gap-2 px-3 py-2">
              {(() => {
                const Icon = ENV_ICON[env];
                return <Icon className="size-4 text-[#ff9a5c]" />;
              })()}
              <div className="leading-tight">
                <div className="text-[12.5px] font-semibold">Field Life</div>
                <div className="text-[10.5px] text-white/55">{ENVS[env].title}</div>
              </div>
              <HudButton title="Restart" className="ml-1 px-2" onClick={restart}>
                <RotateCcw className="size-3.5" />
              </HudButton>
            </Glass>
            <Glass className="order-3 flex min-w-0 flex-1 basis-full items-center gap-1 overflow-x-auto px-2 py-2 xl:order-none xl:basis-auto">
              {STAGES.map((st, i) => {
                const isDone = i < si || (i === si && stageComplete(s) && st.id !== "produce");
                const cur = i === si;
                return (
                  <div key={st.id} className="flex min-w-fit items-center gap-1">
                    <div
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-semibold whitespace-nowrap",
                        cur ? "bg-[#ff7a33] text-[#160a03]" : isDone ? "text-[#5fe08a]" : "text-white/40",
                      )}
                    >
                      {isDone && !cur ? <Check className="size-3" /> : <span className="font-mono text-[10px] opacity-70">{i + 1}</span>}
                      {st.short}
                    </div>
                    {i < STAGES.length - 1 && <div className={cn("h-px w-3", i < si ? "bg-[#5fe08a]/60" : "bg-white/15")} />}
                  </div>
                );
              })}
            </Glass>
            <Glass className="ml-auto flex items-center gap-3 px-3 py-2">
              <div className="leading-tight">
                <div className="text-[10px] text-white/45 uppercase">{s.stage === "produce" && s.prod.online ? "On stream" : "Day"}</div>
                <div className="font-mono text-[13px] font-semibold tabular-nums">
                  {s.stage === "produce" && s.prod.online ? `${(s.prod.day / 365).toFixed(1)} y` : Math.floor(s.day)}
                </div>
              </div>
              <div className="leading-tight">
                <div className="text-[10px] text-white/45 uppercase">Spend</div>
                <div className="font-mono text-[13px] font-semibold tabular-nums">{fmtMoney(s.cost)}</div>
              </div>
              <div className="hidden leading-tight sm:block">
                <div className="text-[10px] text-white/45 uppercase">NPT</div>
                <div className={cn("font-mono text-[13px] font-semibold tabular-nums", s.npt > 0 && "text-[#ffc14d]")}>{s.npt.toFixed(1)} d</div>
              </div>
              <div className="flex items-center gap-1">
                <HudButton title={s.paused ? "Resume (Space)" : "Pause (Space)"} className="px-2" onClick={() => act((x) => void (x.paused = !x.paused))}>
                  {s.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                </HudButton>
                {([1, 4, 16] as const).map((v) => (
                  <HudButton key={v} active={s.speed === v} className="px-2" title={`Speed ${v}×`} onClick={() => act((x) => void (x.speed = v))}>
                    {v}×
                  </HudButton>
                ))}
              </div>
            </Glass>
          </div>

          {alarm && (
            <div className="flex justify-center">
              <div
                className={cn(
                  "pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold shadow-lg",
                  alarm.tone === "alarm" ? "animate-pulse bg-[#d03b3b] text-white" : "bg-[#fab219] text-[#1a1203]",
                )}
              >
                <Siren className="size-4" /> {alarm.text}
              </div>
            </div>
          )}
          {s.paused && (
            <div className="flex justify-center">
              <div className="pointer-events-auto rounded-lg bg-black/60 px-3 py-1 text-[12px] font-semibold text-white/80">Paused · press Space</div>
            </div>
          )}

          {/* Side panels */}
          <div className="flex min-h-0 flex-1 items-start justify-between gap-2">
            <div className={cn("flex max-h-full min-h-0 w-full flex-col sm:w-[330px]", panel !== "mission" && "max-md:hidden")}>
              <Mission s={s} act={act} />
            </div>
            <div className={cn("flex max-h-full min-h-0 w-full flex-col gap-2 overflow-y-auto sm:w-[340px]", panel !== "instruments" && "max-md:hidden")}>
              <Instruments s={s} version={version} act={act} />
            </div>
          </div>

          {/* Bottom bar */}
          <div className="flex flex-wrap items-end gap-2">
            <Glass className="hidden max-w-[420px] min-w-0 flex-1 px-3 py-2 lg:block">
              <ul className="space-y-0.5">
                {s.events.slice(0, 3).map((e, i) => (
                  <li key={e.id} className={cn("flex gap-2 text-[11.5px] leading-snug", i > 0 && "opacity-60")}>
                    <span className="shrink-0 font-mono text-white/45">{e.at}</span>
                    <span
                      className={cn(
                        e.kind === "alarm" ? "text-[#ff8a8a]" : e.kind === "warn" ? "text-[#ffc14d]" : e.kind === "good" ? "text-[#7fe7a2]" : "text-white/80",
                      )}
                    >
                      {e.text}
                    </span>
                  </li>
                ))}
                {s.events.length === 0 && <li className="text-[11.5px] text-white/45">Mission log: events appear here as the campaign unfolds.</li>}
              </ul>
            </Glass>
            <Glass className="mx-auto flex flex-wrap items-center gap-1 px-2 py-1.5">
              <div className="flex gap-1 md:hidden">
                <HudButton active={panel === "mission"} onClick={() => setPanel((v) => (v === "mission" ? null : "mission"))}>
                  Phase
                </HudButton>
                <HudButton active={panel === "instruments"} onClick={() => setPanel((v) => (v === "instruments" ? null : "instruments"))}>
                  Gauges
                </HudButton>
              </div>
              {CAMERAS.filter((c) => c.id !== "subsea" || env !== "onshore").map((c) => {
                const Icon = c.icon;
                return (
                  <HudButton key={c.id} active={activeCam === c.id} title={`${c.label} (${c.key})`} onClick={() => goCam(c.id)}>
                    <Icon className="size-3.5" />
                    <span className="hidden xl:inline">{c.label}</span>
                  </HudButton>
                );
              })}
              <div className="mx-1 h-5 w-px bg-white/15" />
              <HudButton active={xrayOn} title="X-ray: open the cutaway (X)" onClick={() => setXray(!xrayOn)}>
                {xrayOn ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                <span className="hidden xl:inline">X-ray</span>
              </HudButton>
              <HudButton active={labels} title="Labels (L)" onClick={() => setLabels((v) => !v)}>
                <Tag className="size-3.5" />
              </HudButton>
              <HudButton active={night} title="Night shift (N)" onClick={() => setNight((v) => !v)}>
                {night ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
              </HudButton>
              <HudButton title="Fullscreen (F)" onClick={toggleFull}>
                {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              </HudButton>
            </Glass>
          </div>
        </div>
      )}

      {s.prod.ended && <Summary s={s} onRestart={restart} />}
    </div>
  );
}
