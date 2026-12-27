"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Activity,
  Anchor,
  Aperture,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  Circle,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Crosshair,
  Drill,
  Eye,
  EyeOff,
  Factory,
  Footprints,
  Gauge,
  ImageDown,
  Keyboard,
  LayoutGrid,
  Lightbulb,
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
  Save,
  ScanLine,
  ScrollText,
  CalendarDays,
  FolderOpen,
  Ship,
  Settings2,
  Siren,
  Sparkles,
  Sun,
  Tag,
  Trophy,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Compass as WalkCompass, Crosshair as WalkCrosshair, LookPrompt } from "@/components/training/WalkHud";
import { sendResult, shareTarget } from "@/components/training/share";
import { equip } from "@/lib/field/equipment";
import {
  ENVS,
  PIT_BASE,
  PLANS,
  PLAN_LIST,
  PUMP_GPS,
  RESERVOIR,
  SECTIONS,
  STAGES,
  TASK,
  advanceStage,
  canStart,
  drillTotals,
  facilityOf,
  fmtK,
  fmtMM,
  fmtMoney,
  formationAt,
  grade,
  mdOf,
  minFlowOf,
  padOf,
  pick,
  porePressure,
  posAt,
  ppAt,
  sectionEnd,
  setOnBottom,
  stageComplete,
  stageIndex,
  startTask,
  tasksFor,
  testRate,
  tipOf,
  weakPoint,
  weatherHolds,
  wellName,
  wellTD,
  FieldStore,
  initialState,
  type Env,
  type EventTag,
  type FieldEvent,
  type FieldState,
  type PlanId,
} from "@/lib/field/model";
import { DEFAULT_UI, EMPTY_RAW, FIELD_UI_KEY, type FieldRecord, type FieldUi, type PanelPos } from "@/lib/field/save";
import {
  FIELD_INDEX_KEY,
  addActivity,
  addSnapshot,
  createProject,
  deleteProject,
  duplicateProject,
  eventsToActivity,
  loadProjectRun,
  migrateLegacy,
  readHistory,
  readIndex,
  renameProject,
  restoreSnapshot,
  rewindProject,
  saveProject,
  summarize,
  type Activity as ActivityEntry,
  type ProjectMeta,
  type Snapshot,
} from "@/lib/field/projects";
import { useLocalStore } from "@/lib/localStore";
import { cn } from "@/components/ui/Panel";
import type { Aim, CameraId, World } from "./engine/World";
import { FieldAudio, type Weather } from "./engine/audio";
import { Glass, KillSheetView, LogPanel, MudLog, MudWindow, NodalChart, ProcessFlow, ProdChart, Readout, SeismicPanel } from "./hud";
import { DragPanel, Section } from "./panels";
import { HudButton, HudSlider, Tabs, type Act } from "./controls";
import { GaugeCluster, RecorderChart, WellPath } from "./console";
import { PadPlanner, PadWells, ProblemPanel, Trainer, problemOf } from "./operations";
import { Recorder } from "./recorder";
import { EquipGuide } from "./guide";
import { ActivityView, PastBanner, ProjectsHub, playTime } from "./projects";
import { EQUIP_EVENT } from "@/lib/field/equipment";
import { JAR_PERIOD, overbalanceOf, phaseOf, stringOps } from "@/lib/field/ops";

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

const WEATHER: { id: Weather; label: string; icon: typeof Cloud }[] = [
  { id: "clear", label: "Clear", icon: Sun },
  { id: "rain", label: "Rain", icon: CloudRain },
  { id: "storm", label: "Storm", icon: CloudLightning },
];

const SHORTCUTS: [string, string][] = [
  ["Space", "Pause / resume"],
  ["1 – 7", "Camera presets"],
  ["X", "X-ray cutaway"],
  ["L", "Labels"],
  ["E", "Equipment guide (or click any ⓘ label)"],
  ["N", "Night shift"],
  ["W", "Weather: auto → clear → rain → storm"],
  ["C", "Cinematic orbit"],
  ["G", "Graphics: auto → high → low"],
  ["M", "Mute sound"],
  ["H", "Photo mode (hide the HUD)"],
  ["P", "Save a screenshot"],
  ["F", "Fullscreen"],
  ["?", "This help"],
];

/* ------------------------------------------------------------------ */
/* Mission panel                                                       */
/* ------------------------------------------------------------------ */

function Mission({ s, act, onPreview }: { s: FieldState; act: Act; onPreview: (id: PlanId | null) => void }) {
  const stage = STAGES[stageIndex(s.stage)];
  const tasks = tasksFor(s);
  const next = tasks.find((t) => !s.done[t.id]);
  const running = s.task ? TASK[s.task.id] : null;
  const focus = running ?? next ?? null;
  const complete = stageComplete(s);
  const nextStage = STAGES[stageIndex(s.stage) + 1];
  const drillTasks = s.stage === "drill";
  const tip = tipOf(s);
  const problem = problemOf(s);
  const plan = PLANS[s.drill.plan];
  const choosing = s.stage === "complete" && canStart(s, "skid").ok;
  const onWell = s.stage === "drill" || s.stage === "evaluate" || s.stage === "complete";

  return (
    <div className="pb-3">
      <div className="px-3">
        <div className="text-[18px] leading-tight font-semibold text-white">{stage.title}</div>
        <p className="mt-1 text-[12.5px] leading-snug text-white/65">{stage.summary}</p>
        {onWell && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-white/[0.05] px-2.5 py-1.5">
            <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: plan.color }} />
            <div className="min-w-0 leading-tight">
              <div className="text-[12.5px] font-semibold text-white">
                {wellName(s.wells.length)} · {plan.name}
              </div>
              <div className="text-[11px] text-white/55">
                Slot {plan.slot} · {plan.profile}
                {s.drill.sidetracks.length > 0 && ` · sidetrack ${s.drill.sidetracks.length}`}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="mt-3 px-3">
        {!drillTasks && !choosing && (
          <ol className="space-y-1">
            {tasks.map((t, i) => {
              const isDone = Boolean(s.done[t.id]);
              const isRun = s.task?.id === t.id;
              const isNext = !isRun && next?.id === t.id;
              return (
                <li
                  key={t.id}
                  className={cn(
                    "relative flex items-center gap-2 overflow-hidden rounded-lg px-2 py-1.5 text-[12.5px]",
                    isRun ? "bg-[#ff7a33]/15 text-white" : isNext ? "bg-white/[0.06] text-white" : isDone ? "text-white/55" : "text-white/35",
                  )}
                >
                  {isRun && s.task && <div className="absolute inset-y-0 left-0 bg-[#ff7a33]/15" style={{ width: `${Math.min(1, s.task.t / s.task.dur) * 100}%` }} />}
                  {isDone ? (
                    <Check className="relative size-3.5 shrink-0 text-[#5fe08a]" />
                  ) : isRun ? (
                    <LoaderCircle className="relative size-3.5 shrink-0 animate-spin text-[#ff9a5c]" />
                  ) : isNext ? (
                    <Circle className="relative size-3.5 shrink-0 text-[#ff9a5c]" />
                  ) : (
                    <Lock className="relative size-3 shrink-0" />
                  )}
                  <span className="relative truncate">
                    <span className="mr-1 font-mono text-[10px] opacity-50">{i + 1}.</span>
                    {pick(t.title, s.env)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {drillTasks && <DrillPlan s={s} />}

        {choosing && <PadPlanner s={s} act={act} onPreview={onPreview} />}

        {focus && !(problem && running) && (
          <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[13px] font-semibold text-white">{pick(focus.title, s.env)}</div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/72">{pick(focus.desc, s.env)}</p>
            {s.task && s.task.id === focus.id ? (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#ff7a33] transition-[width] duration-100" style={{ width: `${Math.min(1, s.task.t / s.task.dur) * 100}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-white/45">
                  <span className={cn(weatherHolds(s) && "text-[#ffc14d]")}>{weatherHolds(s) ? "Waiting on weather…" : (phaseOf(s) ?? "In progress…")}</span>
                  <span className="font-mono">{Math.round(Math.min(1, s.task.t / s.task.dur) * 100)}%</span>
                </div>
              </div>
            ) : (
              !focus.dynamic && (
                <HudButton tone={focus.id === "rigdown" && canStart(s, "skid").ok ? "default" : "accent"} className="mt-3 w-full py-2" onClick={() => act((x) => startTask(x, focus.id))} disabled={!canStart(s, focus.id).ok}>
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

        {tip && (
          <div className="mt-3 flex gap-2 rounded-lg border border-[#ffd27a]/20 bg-[#ffd27a]/[0.06] p-2.5 text-[11.5px] leading-snug text-[#f3e3bf]">
            <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-[#ffd27a]" />
            <span>{tip}</span>
          </div>
        )}
        {drillTasks && s.drill.status !== "done" && <Trainer s={s} act={act} />}
      </div>
    </div>
  );
}

function DrillPlan({ s }: { s: FieldState }) {
  const d = s.drill;
  const minFlow = minFlowOf(d);
  return (
    <div className="space-y-1">
      {SECTIONS.map((sec, i) => {
        const doneSec = d.casingSet > i;
        const cur = d.section === i && !doneSec;
        const from = i === 0 ? 0 : sectionEnd(d, i - 1);
        const to = sectionEnd(d, i);
        const prog = doneSec ? 1 : cur ? (d.depth - from) / (to - from) : 0;
        return (
          <div key={sec.id} className={cn("rounded-lg px-2 py-1.5", cur ? "bg-white/[0.07]" : "")}>
            <div className="flex items-center gap-2 text-[12.5px]">
              {doneSec ? <Check className="size-3.5 text-[#5fe08a]" /> : cur ? <Drill className="size-3.5 text-[#ff9a5c]" /> : <Lock className="size-3 text-white/35" />}
              <span className={cn(doneSec ? "text-white/60" : cur ? "text-white" : "text-white/40")}>
                {sec.holeLabel} {sec.name} → {sec.casing}
              </span>
              <span className="ml-auto font-mono text-[11px] text-white/45">{Math.round(mdOf(s, to)).toLocaleString("en-US")} ft</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#ff7a33]" style={{ width: `${Math.max(0, Math.min(1, prog)) * 100}%` }} />
            </div>
            {cur && (
              <div className="mt-1 text-[11px] text-white/50">
                Flow ≥ {minFlow} gpm to clean the hole · plan MW {sec.mwRange[0]}–{sec.mwRange[1]} ppg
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

const INSTRUMENT_TITLE: Record<FieldState["stage"], string> = {
  survey: "Geophysics",
  plan: "Well design",
  rigup: "Mobilisation",
  drill: "Driller's console",
  evaluate: "Petrophysics",
  complete: "Completion",
  produce: "Production",
};

function Instruments({ s, version, act, recorder }: { s: FieldState; version: number; act: Act; recorder: Recorder }) {
  const env = ENVS[s.env];
  switch (s.stage) {
    case "survey":
    case "plan":
      return (
        <>
          <Section title="Seismic section · inline through the crest" right={<Radar className="size-3.5 text-white/40" />}>
            <div className="px-3 pb-3">
              <SeismicPanel s={s} version={version} />
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <Readout small label="Survey cost" value={fmtMoney(env.surveyCost)} />
                <Readout small label="Traces" value={s.done.acquire ? "1.2 M" : "—"} />
                <Readout small label="STOIIP" value={s.done.interpret ? fmtMM(env.stoiip) : "—"} unit={s.done.interpret ? "stb" : undefined} hint="Stock-tank oil initially in place: oil volume in the trap at surface conditions." />
                <Readout small label="Fold" value={s.done.process ? "60" : "—"} hint="How many traces are stacked into each image point. Higher fold, less noise." />
                <Readout small label="Bin size" value="25 × 25" unit="m" hint="Spacing of the image grid: smaller bins resolve smaller features." />
                <Readout small label="Record" value="6" unit="s TWT" hint="Two-way travel time recorded per shot." />
              </div>
            </div>
          </Section>
          {s.stage === "plan" && (
            <Section title="Casing & mud plan">
              <div className="px-3 pb-3">
                {s.done.design ? (
                  <>
                    <MudWindow s={s} version={version} />
                    <table className="mt-2 w-full text-[11.5px]">
                      <thead>
                        <tr className="text-[10px] text-white/45 uppercase">
                          <th className="py-1 text-left font-medium">Hole</th>
                          <th className="py-1 text-left font-medium">Casing</th>
                          <th className="py-1 text-right font-medium">Shoe</th>
                          <th className="py-1 text-right font-medium">MW ppg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SECTIONS.map((sec, i) => (
                          <tr key={sec.id} className="border-t border-white/8">
                            <td className="py-1 text-white/70">{sec.holeLabel}</td>
                            <td className="py-1 text-white">{sec.casing}</td>
                            <td className="py-1 text-right font-mono text-white/70">{Math.round(mdOf(s, sectionEnd(s.drill, i))).toLocaleString("en-US")} ft</td>
                            <td className="py-1 text-right font-mono text-white/70">
                              {sec.mwRange[0]}–{sec.mwRange[1]}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <Readout small label="Planned TD" value={(wellTD(s.drill) + env.rkbFt).toLocaleString("en-US")} unit="ft MD" />
                      <Readout small label="Max PP" value={ppAt(RESERVOIR.top).toFixed(1)} unit="ppg" />
                      <Readout small label="Dry-hole AFE" value={fmtMoney(env.dayRate * 38 + 6_000_000)} hint="Authority for Expenditure: approved budget to drill and abandon if the well is dry." />
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] text-white/55">The pore-pressure / fracture-gradient window and the casing seats appear once the well is designed.</p>
                )}
              </div>
            </Section>
          )}
          {s.stage === "plan" && (
            <Section title="Pad plan: four slots, one cellar">
              <div className="px-3 pb-3">
                <WellPath s={s} version={version} plans />
                <ul className="mt-2 space-y-1">
                  {PLAN_LIST.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-[11.5px]">
                      <span className="h-3 w-1 shrink-0 rounded-full" style={{ background: p.color }} />
                      <span className="text-white/85">
                        Slot {p.slot} · {p.name}
                      </span>
                      <span className="ml-auto font-mono text-white/50">{Math.round(mdOf(s, p.shoes[2])).toLocaleString("en-US")} ft</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11.5px] leading-snug text-white/55">The crest well goes first. If it finds oil, the rig can move along the cellar and drill the others.</p>
              </div>
            </Section>
          )}
        </>
      );
    case "rigup":
      return (
        <Section title="Rig & location" right={<Gauge className="size-3.5 text-white/40" />}>
          <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
            <Readout label="Rig" value={s.env === "onshore" ? "2,000 hp land" : s.env === "shallow" ? "Jack-up" : "Semi-sub"} hint={env.rig} />
            <Readout label="Day rate" value={fmtMoney(env.dayRate)} />
            <Readout label="Water depth" value={env.waterDepthFt ? env.waterDepthFt.toLocaleString("en-US") : "0"} unit="ft" />
            <Readout label="RKB → mudline" value={env.rkbFt.toLocaleString("en-US")} unit="ft" hint="Rotary kelly bushing (the drill-floor datum) to the ground or seabed." />
            <Readout label="Planned TD" value={(wellTD(s.drill) + env.rkbFt).toLocaleString("en-US")} unit="ft MD" />
            <Readout label="Target" value={`${RESERVOIR.top.toLocaleString("en-US")}`} unit="ft BML" />
            <Readout label="Hook capacity" value={s.env === "onshore" ? "750" : s.env === "shallow" ? "1,000" : "2,500"} unit="klb" />
            <Readout label="BOP rating" value={s.env === "deep" ? "15,000" : "10,000"} unit="psi" />
          </div>
        </Section>
      );
    case "drill":
      return <DrillInstruments s={s} version={version} act={act} recorder={recorder} />;
    case "evaluate":
    case "complete":
      return (
        <>
          <Section title={`Wireline logs · ${Math.round(mdOf(s, sectionEnd(s.drill, 1))).toLocaleString("en-US")} ft to TD`} right={<Activity className="size-3.5 text-white/40" />}>
            <div className="px-3 pb-3">
              <LogPanel s={s} version={version} />
            </div>
          </Section>
          <PadWells s={s} />
          <Section title="Reservoir">
            <div className="grid grid-cols-3 gap-1.5 px-3 pb-3">
              <Readout small label="Gas cap" value={s.done.petro ? `${RESERVOIR.goc - RESERVOIR.top}` : "—"} unit="ft" />
              <Readout small label="Oil column" value={s.done.petro ? `${RESERVOIR.owc - RESERVOIR.goc}` : "—"} unit="ft" tone={s.done.petro ? "good" : "default"} />
              <Readout small label="Porosity" value={s.done.petro ? "24%" : "—"} />
              <Readout small label="Sw" value={s.done.petro ? "22%" : "—"} hint="Water saturation: fraction of pore space holding water. The rest holds oil or gas." />
              <Readout small label="Net / gross" value={s.done.petro ? "0.86" : "—"} hint="Fraction of the reservoir interval that is good-quality sand." />
              <Readout small label="Pore pressure" value={ppAt(RESERVOIR.perfTop).toFixed(1)} unit="ppg" />
              <Readout small label="Test rate" value={s.done.test ? fmtK(testRate(s)) : "—"} unit={s.done.test ? "bopd" : undefined} tone={s.done.test ? "good" : "default"} />
              <Readout small label="PI" value={s.done.test ? env.pi.toString() : "—"} unit={s.done.test ? "bbl/d/psi" : undefined} hint="Productivity index: barrels per day for each psi of drawdown." />
              <Readout small label="API gravity" value={s.done.test ? "34°" : "—"} hint="Light crude. Higher API, lighter oil, higher price." />
              {s.stage === "complete" && (
                <>
                  <Readout small label="Perfs" value={s.done.perforate ? PLANS[s.drill.plan].perf.map((x) => (mdOf(s, x) / 1000).toFixed(1)).join("–") : "—"} unit={s.done.perforate ? "k ft" : undefined} />
                  <Readout small label="Packer" value={s.done.tubing ? Math.round(mdOf(s, PLANS[s.drill.plan].packer)).toLocaleString("en-US") : "—"} unit={s.done.tubing ? "ft" : undefined} />
                  <Readout small label="Well cost" value={fmtMoney(s.cost - s.wellStart.cost)} />
                </>
              )}
            </div>
          </Section>
        </>
      );
    case "produce":
      return <ProdInstruments s={s} version={version} act={act} />;
  }
}

function DrillInstruments({ s, version, act, recorder }: { s: FieldState; version: number; act: Act; recorder: Recorder }) {
  const [chart, setChart] = useState<"rec" | "path" | "log" | "window">("rec");
  const [near, setNear] = useState(false);
  const d = s.drill;
  const env = ENVS[s.env];
  const sec = SECTIONS[d.section];
  const at = posAt(d, d.depth);
  const f = formationAt(at.geo);
  const pp = porePressure(d);
  const weak = weakPoint(d);
  const minFlow = minFlowOf(d);
  const gain = d.pit - PIT_BASE;
  const busy = Boolean(s.task);
  const drilling = d.status === "drilling";
  const caseId = `case-${d.section}`;
  const canCase = canStart(s, caseId).ok;
  const canTrip = canStart(s, "trip").ok;
  const done = d.status === "done";
  const tvd = at.tvd + env.waterDepthFt;
  const pumping = d.status === "shut-in" ? 0 : d.flow;
  const annArea = sec.hole * sec.hole - 25;
  const av = pumping > 0 ? (24.5 * pumping) / annArea : 0;
  const lag = pumping > 0 ? ((d.depth + env.rkbFt) * annArea) / 1029.4 / (pumping / 42) : 0;
  const spm = pumping / PUMP_GPS;
  const overbal = overbalanceOf(s);
  const killing = s.task?.id === "kill";
  const problem = problemOf(s);
  return (
    <>
      {problem && <ProblemPanel s={s} act={act} />}
      <Section title={<span className="text-[11px] tracking-normal text-white/75 normal-case">{f.name}</span>} right={<span className="text-[11px] text-white/55">{s.task ? "operation running" : d.status.replace("-", " ")}</span>}>
        <div className="px-3">
          <GaugeCluster s={s} />
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5 px-3">
          <Readout label="Depth" value={Math.round(mdOf(s)).toLocaleString("en-US")} unit="ft MD" hint="Measured depth along the hole, from the drill floor." />
          <Readout label="TVD" value={Math.round(at.tvd + env.rkbFt).toLocaleString("en-US")} unit="ft" hint="True vertical depth. Pressures depend on this, not on the measured depth." />
          <Readout label="Inclination" value={at.inc.toFixed(1)} unit="°" hint="Angle from vertical at the bit. 90° is horizontal." />
          <Readout label="ROP" value={d.rop.toFixed(0)} unit="ft/h" tone={drilling ? "good" : "default"} />
          <Readout label="MW/ECD ppg" value={`${d.mw.toFixed(1)}/${d.ecd.toFixed(1)}`} tone={d.ecd > weak ? "alarm" : d.mw < pp ? "warn" : "default"} hint="Mud weight / equivalent circulating density: static mud weight plus annular friction while pumping." />
          <Readout label="Pit gain" value={`${gain >= 0 ? "+" : ""}${gain.toFixed(1)}`} unit="bbl" tone={d.kick ? "alarm" : d.losing ? "warn" : "default"} />
          <Readout label="Bit wear" value={`${Math.round(d.bitWear * 100)}%`} tone={d.bitWear > 0.7 ? "alarm" : d.bitWear > 0.45 ? "warn" : "default"} bar={d.bitWear} hint={`Bit #${d.bits}. IADC dull ≈ ${Math.round(d.bitWear * 8)}. Past 90% the cones can drop off.`} />
          <Readout label="Cuttings bed" value={`${Math.round(d.cuttings * 100)}%`} tone={d.cuttings > 0.75 ? "alarm" : d.cuttings > 0.45 ? "warn" : "default"} bar={d.cuttings} />
          <Readout label="String fatigue" value={`${Math.round(Math.min(1, d.fatigue) * 100)}%`} tone={d.fatigue > 0.75 ? "alarm" : d.fatigue > 0.5 ? "warn" : "default"} bar={d.fatigue} hint="Grows with rotating hours, torque and bends in the hole. A tired string cracks, washes out and parts." />
        </div>
      </Section>

      {d.kill && (
        <Section title="Kill sheet · Wait & Weight" right={<Siren className="size-3.5 text-[#ffc14d]" />}>
          <div className="px-3 pb-3">
            <KillSheetView k={d.kill} progress={killing && s.task ? Math.min(1, s.task.t / s.task.dur) : null} version={version} />
          </div>
        </Section>
      )}

      <Section title="Controls" className="mt-3">
        <div className="px-3 pb-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            <HudSlider label="Weight on bit" value={d.wob} min={0} max={50} step={1} unit="klbf" onChange={(v) => act((x) => void (x.drill.wob = v))} disabled={done} marks={[15, 40]} />
            <HudSlider label="Rotary speed" value={d.rpm} min={0} max={200} step={5} unit="rpm" onChange={(v) => act((x) => void (x.drill.rpm = v))} disabled={done} marks={[80, 160]} />
            <HudSlider
              label="Flow rate"
              value={d.flow}
              min={0}
              max={1100}
              step={10}
              unit="gpm"
              onChange={(v) => act((x) => void (x.drill.flow = v))}
              disabled={done || d.status === "shut-in"}
              marks={[Math.max(sec.flowRange[0], minFlow), sec.flowRange[1]]}
              hint={d.flow < minFlow ? <span className="text-[#ffc14d]">Needs {minFlow} gpm to clean</span> : undefined}
            />
            <HudSlider
              label="Mud weight"
              value={d.mwTarget}
              min={8.5}
              max={14}
              step={0.1}
              unit="ppg"
              onChange={(v) => act((x) => void (x.drill.mwTarget = v))}
              disabled={done}
              marks={sec.mwRange}
              hint={Math.abs(d.mwTarget - d.mw) > 0.05 ? `Mixing: ${d.mw.toFixed(1)} now` : undefined}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2.5">
            {!done && !canCase && (
              <HudButton
                tone={drilling ? "default" : "accent"}
                active={drilling}
                className="flex-1 py-2"
                disabled={busy || (d.status !== "drilling" && d.status !== "off-bottom")}
                onClick={() => act((x) => setOnBottom(x, x.drill.status !== "drilling"))}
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
              <HudButton tone="good" className="flex-1 py-2" onClick={() => act((x) => startTask(x, caseId))}>
                Run {sec.casing} casing & cement
              </HudButton>
            )}
            {canTrip && (
              <HudButton tone={d.bitWear > 0.7 ? "accent" : "default"} className="flex-1 py-2" hint={pick(TASK.trip.desc, s.env)} onClick={() => act((x) => startTask(x, "trip"))}>
                {pick(TASK.trip.button, s.env)}
              </HudButton>
            )}
          </div>
        </div>
      </Section>

      <Section>
        <div className="px-3 pt-2.5 pb-3">
          <Tabs
            value={chart}
            onChange={setChart}
            items={[
              ["rec", "Recorder"],
              ["path", "Well path"],
              ["log", "Mud log"],
              ["window", "Pressures"],
            ]}
          />
          <div className="mt-2">
            {chart === "rec" && <RecorderChart rec={recorder} version={version} />}
            {chart === "path" && (
              <>
                <WellPath s={s} version={version} near={near} plans={!near} />
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-white/55">
                  <span>
                    {Math.round(at.disp).toLocaleString("en-US")} ft from the slot · {Math.round(wellTD(d) - d.depth).toLocaleString("en-US")} ft to go
                  </span>
                  <HudButton active={near} className="px-2 py-1 text-[11px]" onClick={() => setNear(!near)}>
                    {near ? "Whole field" : "Zoom to bit"}
                  </HudButton>
                </div>
              </>
            )}
            {chart === "window" && (
              <>
                <div className="mb-1 text-[11px] text-white/55">
                  Pore {pp.toFixed(1)} · shoe strength {weak.toFixed(1)} ppg · hydrostatic {Math.round(d.mw * 0.052 * tvd).toLocaleString("en-US")} psi
                </div>
                <MudWindow s={s} version={version} />
              </>
            )}
            {chart === "log" && <MudLog s={s} version={version} />}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1">
            <Readout small label="Gas" value={d.gas.toFixed(d.gas < 10 ? 1 : 0)} unit="u" tone={d.gas > 150 ? "alarm" : d.gas > 40 ? "warn" : "default"} hint="Total gas in the returns from the mud-logging unit." />
            <Readout small label="Dxc" value={d.dxc ? d.dxc.toFixed(2) : "—"} hint="Corrected d-exponent: ROP normalised for WOB, RPM, bit size and mud weight. It drops when pore pressure rises." />
            <Readout small label="MSE" value={d.mse ? d.mse.toFixed(0) : "—"} unit="ksi" hint="Mechanical specific energy: energy spent per volume of rock. Close to rock strength = efficient drilling." />
            <Readout small label="SPM" value={Math.round(spm).toString()} hint={`Pump strokes per minute at ${PUMP_GPS} gal/stroke.`} />
            <Readout small label="AV" value={Math.round(av).toString()} unit="ft/min" tone={av > 0 && pumping < minFlow ? "warn" : "default"} hint="Annular velocity around the drill pipe. It lifts cuttings to surface." />
            <Readout small label="Lag" value={lag ? lag.toFixed(0) : "—"} unit="min" hint="Bottoms-up time: how long cuttings and gas take to reach the shakers." />
            <Readout small label="Overbal." value={Math.round(overbal).toLocaleString("en-US")} unit="psi" tone={overbal < 0 ? "alarm" : overbal < 150 ? "warn" : "default"} hint="Hydrostatic pressure minus pore pressure at the bit." />
            <Readout small label="Bits used" value={String(d.bits)} />
          </div>
        </div>
      </Section>
    </>
  );
}

function ProdInstruments({ s, version, act }: { s: FieldState; version: number; act: Act }) {
  const [chart, setChart] = useState<"history" | "nodal" | "process">("process");
  const p = s.prod;
  const env = ENVS[s.env];
  const fac = facilityOf(s);
  const pad = padOf(s);
  const espOk = canStart(s, "esp").ok;
  const rf = p.cumOil / pad.stoiip;
  const utc = p.cumOil > 1000 ? (p.capex + p.cumOpex) / p.cumOil : null;
  return (
    <>
      <Section title={env.facilityName} right={<Factory className="size-3.5 text-white/40" />}>
        <div className="grid grid-cols-3 gap-1.5 px-3">
          <Readout label="Oil" value={fmtK(p.oil)} unit="bopd" tone={p.online && p.oil > 0 ? "good" : "default"} bar={p.oil / fac.oilCap} />
          <Readout label="Water cut" value={`${Math.round(p.wc * 100)}%`} tone={p.wc > 0.6 ? "warn" : "default"} bar={p.wc} hint="Share of produced liquid that is water (BS&W)." />
          <Readout label="Gas" value={p.gas.toFixed(1)} unit="MMscf/d" />
          <Readout label="Reservoir P" value={Math.round(p.pr).toLocaleString("en-US")} unit="psi" />
          <Readout label="BHP flowing" value={Math.round(p.pwf).toLocaleString("en-US")} unit="psi" />
          <Readout label="GOR" value={Math.round(p.gor).toString()} unit="scf/bbl" hint="Gas-oil ratio. It climbs once reservoir pressure falls below the bubble point." />
          <Readout label="Cum. oil" value={fmtMM(p.cumOil)} unit="bbl" />
          <Readout label="Storage" value={`${Math.round((p.tank / env.storageBbl) * 100)}%`} bar={p.tank / env.storageBbl} />
          <Readout label="Cash" value={fmtMoney(p.cash)} tone={p.cash >= 0 ? "good" : "warn"} />
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-1 px-3">
          <Readout small label="THP" value={Math.round(p.thp).toString()} unit="psi" hint="Tubing head pressure upstream of the choke." />
          <Readout small label="Drawdown" value={Math.round(Math.max(0, p.pr - p.pwf)).toLocaleString("en-US")} unit="psi" hint="Reservoir pressure minus flowing bottom-hole pressure: the push that drives flow." />
          <Readout small label="RF" value={`${(rf * 100).toFixed(1)}%`} hint="Recovery factor: share of the oil in place produced so far." />
          <Readout small label="Liquid" value={fmtK(p.oil + p.water)} unit="blpd" tone={p.constrained ? "warn" : "default"} />
          <Readout small label="Revenue" value={fmtMoney(p.revenueDay)} unit="/d" />
          <Readout small label="Opex" value={fmtMoney(p.opexDay)} unit="/d" />
          {pad.injectors > 0 && <Readout small label="Injection" value={fmtK(p.winj)} unit="bwpd" tone={p.winj > 0 ? "good" : "default"} hint="Water pumped into the aquifer through the injector to hold reservoir pressure and sweep oil." />}
          <Readout small label="Flare MMscf/d" value={p.flared.toFixed(2)} tone={p.flared > 1 ? "warn" : "default"} hint="Gas the facility cannot use or export is burnt at the flare." />
          <Readout small label="CO₂ tonnes" value={fmtK(p.co2)} hint="Cumulative CO₂ from fuel gas and flaring." />
        </div>
        <div className="px-3 pt-2.5 pb-3">
          <Tabs
            value={chart}
            onChange={setChart}
            items={[
              ["process", "Process"],
              ["nodal", "Nodal (IPR/VLP)"],
              ["history", "History"],
            ]}
          />
          <div className="mt-2">
            {chart === "process" && <ProcessFlow s={s} />}
            {chart === "nodal" && <NodalChart s={s} version={version} />}
            {chart === "history" && <ProdChart s={s} version={version} />}
          </div>
          {utc !== null && (
            <div className="mt-2 text-[11px] text-white/50">
              Unit technical cost <span className="font-mono text-white/80">${utc.toFixed(1)}/bbl</span> · break-even oil price{" "}
              <span className="font-mono text-white/80">${(env.opexPerBbl + (p.capex / Math.max(1, p.cumOil))).toFixed(0)}</span>
            </div>
          )}
        </div>
      </Section>
      <Section title="Production controls">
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
            marks={[35, 70]}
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
      </Section>
      <PadWells s={s} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Alarm, toast & summary                                              */
/* ------------------------------------------------------------------ */

function alarmOf(s: FieldState): { text: string; tone: "alarm" | "warn" } | null {
  const d = s.drill;
  if (s.stage === "drill") {
    if (d.kick && d.status !== "shut-in") return { text: "KICK. The well is flowing. Shut it in now.", tone: "alarm" };
    if (d.status === "shut-in") return { text: "Well shut in on the BOP. Circulate the kick out and kill the well.", tone: "warn" };
    if (d.status === "fish") return s.task ? null : { text: d.fish?.kind === "junk" ? "JUNK IN THE HOLE. Clear it before drilling ahead." : "TWIST-OFF. Part of the string is lost in the hole.", tone: "alarm" };
    if (d.status === "stuck") return s.task ? null : { text: d.stuckBy === "diff" ? "DIFFERENTIALLY STUCK. Free the pipe." : "PACKED OFF. Work the string free.", tone: "alarm" };
    if (d.washout > 0 && d.flags.wash && !s.task) return { text: "WASHOUT. Pump pressure is falling: trip out before the pipe parts.", tone: "alarm" };
    if (d.losing) return { text: `LOSSES. ${Math.round(d.lossRate)} bbl/h into the formation. Cut flow or pump LCM.`, tone: "alarm" };
    if (d.status === "section-td") return { text: `Section TD. Run the ${SECTIONS[d.section].casing} casing.`, tone: "warn" };
  }
  if (s.stage === "produce" && s.prod.dead) return { text: "The well has died. Install an ESP to lift it.", tone: "alarm" };
  if (weatherHolds(s)) return { text: `Waiting on weather: ${pick(TASK[s.task!.id].title, s.env).toLowerCase()} is on hold. The day rate keeps running.`, tone: "warn" };
  return null;
}

const TOAST: Partial<Record<EventTag, { title: string; color: string }>> = {
  discovery: { title: "Discovery!", color: "#5fe08a" },
  "first-oil": { title: "First oil", color: "#5fe08a" },
  payback: { title: "Payback", color: "#ffd27a" },
  td: { title: "Well at TD", color: "#5fe08a" },
  million: { title: "1 MM bbl", color: "#ffd27a" },
  spud: { title: "Spud-in", color: "#ff9a5c" },
  stage: { title: "New phase", color: "#ff9a5c" },
  end: { title: "Field life complete", color: "#5fe08a" },
  fished: { title: "Fish on!", color: "#5fe08a" },
  free: { title: "Pipe is moving", color: "#5fe08a" },
  miss: { title: "No luck this run", color: "#ffc14d" },
  sidetrack: { title: "New hole started", color: "#ff9a5c" },
};

function Toast({ s }: { s: FieldState }) {
  const e = s.events.find((x) => x.tag && TOAST[x.tag]);
  if (!e || e.t === undefined || s.clock - e.t > 5 || s.clock < e.t) return null;
  const k = TOAST[e.tag!]!;
  const age = s.clock - e.t;
  return (
    <div className="flex justify-center" style={{ opacity: age > 4.3 ? Math.max(0, (5 - age) / 0.7) : 1 }}>
      <div className="pointer-events-auto flex max-w-xl animate-[fl-pop_0.45s_ease-out] items-center gap-3 rounded-2xl border border-white/15 bg-[#0c0e12]/85 px-4 py-2.5 shadow-[0_12px_50px_rgba(0,0,0,0.5)] backdrop-blur-md">
        <Sparkles className="size-5 shrink-0" style={{ color: k.color }} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold" style={{ color: k.color }}>
            {k.title}
          </div>
          <div className="text-[12px] leading-snug text-white/75">{e.text}</div>
        </div>
      </div>
    </div>
  );
}

function Summary({ s, onNew, onProjects, best }: { s: FieldState; onNew: () => void; onProjects: () => void; best: FieldRecord | undefined }) {
  const g = grade(s);
  const p = s.prod;
  const env = ENVS[s.env];
  const npv = p.cash;
  const tot = drillTotals(s);
  const pad = padOf(s);
  const newBest = !best || best.score <= g.score;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
      <Glass className="w-full max-w-xl p-6">
        <div className="text-[11px] font-semibold tracking-[0.2em] text-[#ff9a5c] uppercase">Field life complete · {env.name}</div>
        <div className="mt-2 flex items-end gap-4">
          <div className="text-6xl font-semibold text-white">{g.letter}</div>
          <div className="pb-2 text-[14px] text-white/70">Score {g.score} / 100</div>
          <div className={cn("mb-2 ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold", newBest ? "bg-[#ffd27a]/15 text-[#ffd27a]" : "bg-white/8 text-white/60")}>
            <Trophy className="size-3.5" /> {newBest ? "New personal best" : `Your best: ${best!.letter} · ${best!.score}`}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Readout label="Ultimate recovery" value={fmtMM(p.cumOil)} unit="bbl" tone="good" />
          <Readout label="Recovery factor" value={`${((p.cumOil / pad.stoiip) * 100).toFixed(0)}%`} />
          <Readout label="Field life" value={(p.day / 365).toFixed(1)} unit="years" />
          <Readout label="Capex" value={fmtMoney(p.capex)} />
          <Readout label="Net cash" value={fmtMoney(npv)} tone={npv >= 0 ? "good" : "alarm"} />
          <Readout label="Payback" value={p.paybackDay === null ? "never" : `${Math.round(p.paybackDay)} d`} />
          <Readout label="Wells" value={pad.injectors ? `${pad.producers} + ${pad.injectors} inj` : String(pad.producers)} />
          <Readout label="Hole drilled" value={Math.round(tot.footage).toLocaleString("en-US")} unit="ft" />
          <Readout label="Fish / sidetracks" value={`${tot.fished} / ${tot.sidetracks}`} hint="Times lost equipment was recovered, and times the hole had to be sidetracked." />
          <Readout label="Kicks" value={String(tot.kicks)} tone={tot.kicks ? "warn" : "good"} />
          <Readout label="Incidents" value={String(tot.incidents)} tone={tot.incidents ? "alarm" : "good"} />
          <Readout label="NPT" value={s.npt.toFixed(1)} unit="days" />
          <Readout label="Peak rate" value={fmtK(p.peak)} unit="bopd" />
          <Readout label="Unit cost" value={p.cumOil ? `$${((p.capex + p.cumOpex) / p.cumOil).toFixed(1)}` : "—"} unit="/bbl" />
          <Readout label="CO₂" value={fmtK(p.co2)} unit="t" />
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-white/70">
          {tot.incidents
            ? "A well-control incident cost days and money. Watch for drilling breaks and pit gain, and weight up before the reservoir."
            : tot.kicks
              ? "The kick was handled, but the best crews weight up when ROP jumps in the transition zone."
              : "Clean well: no kicks taken. "}
          {p.paybackDay === null ? " The project never paid back. Try more aggressive choke management or a cheaper environment." : ""}
        </p>
        <div className="mt-5 flex gap-2">
          <HudButton tone="accent" className="px-4 py-2" onClick={onNew}>
            <RotateCcw className="size-3.5" /> Run another field
          </HudButton>
          <HudButton className="px-4 py-2" onClick={onProjects}>
            <FolderOpen className="size-3.5" /> All projects
          </HudButton>
        </div>
      </Glass>
    </div>
  );
}

function Help({ onClose, demo }: { onClose: () => void; demo?: boolean }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <Glass className="w-full max-w-md p-5">
        <div onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <div className="text-[14px] font-semibold">Keyboard shortcuts</div>
            <HudButton title="Close" className="px-2" onClick={onClose}>
              <X className="size-3.5" />
            </HudButton>
          </div>
          <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
            {SHORTCUTS.map(([k, v]) => (
              <div key={k} className="contents">
                <kbd className="rounded-md bg-white/10 px-2 py-0.5 text-center font-mono text-[11.5px]">{k}</kbd>
                <span className="text-white/75">{v}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-white/50">
            Drag a panel by its header to move it, use the chevron to minimise it, and double-click a header to snap it back. Progress saves
            automatically {demo ? "in this browser" : "to your account"}, project by project.
          </p>
        </div>
      </Glass>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

/** What changed between two milestone keys, as a snapshot label. */
const milestoneKey = (st: FieldState) =>
  `${st.stage}|${st.drill.casingSet}|${st.wells.length}|${st.prod.online}|${st.prod.ended}|${Object.keys(st.done).sort().join(",")}`;

function labelOf(st: FieldState) {
  const stage = STAGES.find((x) => x.id === st.stage);
  if (st.prod.ended) return "Field life complete";
  if (st.stage === "produce" && st.prod.online) return `On stream · ${(st.prod.day / 365).toFixed(1)} y`;
  if (st.stage === "drill") return `${stage?.title ?? "Drilling"} · ${wellName(st.wells.length)} · ${st.drill.casingSet} string${st.drill.casingSet === 1 ? "" : "s"} set · day ${Math.floor(st.day)}`;
  return `${stage?.title ?? st.stage} · day ${Math.floor(st.day)}`;
}

function milestoneText(prev: string, st: FieldState) {
  const [stage, casing, wells, online, , done = ""] = prev.split("|");
  if (st.prod.ended) return "Field reached its economic limit";
  if (String(st.prod.online) !== online && st.prod.online) return "First oil";
  if (stage !== st.stage) return `${STAGES.find((x) => x.id === st.stage)?.title ?? st.stage} started`;
  if (String(st.wells.length) !== wells) return `${wellName(st.wells.length - 1)} completed`;
  if (String(st.drill.casingSet) !== casing) return `Casing string ${st.drill.casingSet} set`;
  const before = new Set(done.split(","));
  const task = Object.keys(st.done).find((id) => !before.has(id));
  if (task) return TASK[task] ? `${pick(TASK[task].title, st.env)}: done` : "Task done";
  return labelOf(st);
}

export function FieldSimApp({ demo = false }: { demo?: boolean } = {}) {
  const [store] = useState(() => new FieldStore("onshore"));
  const [audio] = useState(() => new FieldAudio());
  const [recorder] = useState(() => new Recorder());
  const version = useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const s = store.state;
  const rootRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<World | null>(null);
  const [indexRaw] = useLocalStore<unknown>(FIELD_INDEX_KEY, EMPTY_RAW);
  const [uiRaw, setUi] = useLocalStore<FieldUi>(FIELD_UI_KEY, DEFAULT_UI);
  const ui: FieldUi = { ...DEFAULT_UI, ...uiRaw, panels: { ...DEFAULT_UI.panels, ...(uiRaw?.panels ?? {}) } };
  const index = useMemo(() => readIndex(indexRaw), [indexRaw]);
  const records = index.records;
  /** The project being played (null on the projects screen). */
  const [projectId, setProjectId] = useState<string | null>(null);
  const projectRef = useRef<string | null>(null);
  const [activity, setActivity] = useState<{ focus: string | null } | null>(null);
  /** Looking at a snapshot: the scene shows it read-only, the live campaign waits in liveRef. */
  const [past, setPast] = useState<{ snap: Snapshot; project: ProjectMeta } | null>(null);
  const pastRef = useRef<{ snap: Snapshot; project: ProjectMeta } | null>(null);
  const liveRef = useRef<{ id: string; run: FieldState } | null>(null);
  /** The current sitting: real seconds played and where it began. */
  const sessionRef = useRef<{ id: string; lastTick: number; total: number; day: number } | null>(null);
  const snapRef = useRef({ key: "", ms: 0 });
  /** Mission-log entries waiting to be written to the activity log. */
  const pendingRef = useRef<ActivityEntry[]>([]);
  const project = index.projects.find((p) => p.id === projectId) ?? null;

  const [xray, setXray] = useState<boolean | null>(null);
  const [night, setNight] = useState(false);
  const [labels, setLabels] = useState(true);
  /** null = follow the simulated weather. */
  const [weatherSel, setWeatherSel] = useState<Weather | null>(null);
  const [cinematic, setCinematic] = useState(false);
  /** Rendering detail. */
  const [quality, setQuality] = useState<"auto" | "high" | "low">("auto");
  /** Plan highlighted in the 3D view while choosing the next well. */
  const [preview, setPreview] = useState<PlanId | null>(null);
  const [hud, setHud] = useState(true);
  const [help, setHelp] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [full, setFull] = useState(false);
  const [front, setFront] = useState("instruments");
  const [cam, setCam] = useState<{ id: CameraId; n: number } | null>(null);
  const [panel, setPanel] = useState<"mission" | "instruments" | null>("mission");
  const [loadError, setLoadError] = useState<string | null>(null);
  /** First-person walk on the onshore location: what the crosshair rests on, the heading, mouse captured. */
  const [walk, setWalk] = useState<{ aim: Aim | null; yaw: number; locked: boolean } | null>(null);
  const optsRef = useRef({ xray, night, labels, weatherSel, cinematic, preview, quality });
  const saveRef = useRef<() => void>(() => {});

  // A snapshot being looked at is read-only.
  const act = useCallback(
    (fn: (x: FieldState) => void) => {
      if (!pastRef.current) store.act(fn);
    },
    [store],
  );
  const env = s.env;

  // Earlier versions kept a single campaign: it becomes the first project.
  useEffect(() => migrateLegacy(), []);

  // Auto-save the open project: the campaign, time played, activity and snapshots.
  useEffect(() => {
    saveRef.current = () => {
      const id = projectRef.current;
      const st = store.state;
      if (!id || pastRef.current || !st.started) return;
      const now = Date.now();
      const sess = sessionRef.current ?? (sessionRef.current = { id, lastTick: now, total: 0, day: summarize(st).day });
      const played = document.visibilityState === "visible" ? Math.min(60, Math.max(0, (now - sess.lastTick) / 1000)) : 0;
      sess.lastTick = now;
      sess.total += played;
      if (pendingRef.current.length) {
        addActivity(id, pendingRef.current);
        pendingRef.current = [];
      }
      const key = milestoneKey(st);
      const sr = snapRef.current;
      if (key !== sr.key) {
        const text = milestoneText(sr.key, st);
        addSnapshot(id, st, "milestone", text);
        addActivity(id, [{ at: new Date(now).toISOString(), kind: "milestone", text, sim: st.events[0]?.at, stage: st.stage }]);
        snapRef.current = { key, ms: now };
      } else if (now - sr.ms > 10 * 60_000) {
        addSnapshot(id, st, "day", labelOf(st));
        snapRef.current = { key, ms: now };
      }
      saveProject(id, st, Math.round(played));
    };
  }, [store]);

  /** Start tracking a project that has just been loaded into the scene. */
  const beginTracking = useCallback((id: string, run: FieldState) => {
    projectRef.current = id;
    setProjectId(id);
    sessionRef.current = null;
    pendingRef.current = [];
    snapRef.current = { key: milestoneKey(run), ms: Date.now() };
    if (!readHistory(id).snaps.length) addSnapshot(id, run, "start", "Campaign started");
  }, []);

  /** Close the current sitting: save, and note it in the activity log. */
  const endSession = useCallback(() => {
    saveRef.current();
    const sess = sessionRef.current;
    sessionRef.current = null;
    const st = store.state;
    if (!sess || sess.total < 20 || pastRef.current) return;
    const from = Math.floor(sess.day);
    const to = Math.floor(summarize(st).day);
    addSnapshot(sess.id, st, "session", labelOf(st));
    addActivity(sess.id, [
      { at: new Date().toISOString(), kind: "session", text: `Played ${playTime(sess.total)}${to > from ? ` · day ${from} → ${to}` : ""}`, stage: st.stage, sec: Math.round(sess.total) },
    ]);
    // The session also goes to the workspace chosen on the training page, for the instructor view.
    if (!demo && shareTarget()) {
      const stage = STAGES.find((x) => x.id === st.stage)?.title ?? st.stage;
      void sendResult({
        scenario: "field-session",
        score: null,
        passed: null,
        seconds: sess.total,
        summary: `${ENVS[st.env].name} · ${stage}${to > from ? ` · day ${from} → ${to}` : ` · day ${to}`}`,
        parts: [],
        faults: [],
      });
    }
  }, [store, demo]);

  useEffect(() => {
    const id = window.setInterval(() => saveRef.current(), 15_000);
    const flush = () => saveRef.current();
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        flush();
        audio.suspend(true);
      } else {
        audio.suspend(false);
        // Time away does not count as play.
        if (sessionRef.current) sessionRef.current.lastTick = Date.now();
      }
    };
    window.addEventListener("pagehide", endSession);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pagehide", endSession);
      document.removeEventListener("visibilitychange", onVis);
      endSession();
    };
  }, [audio, endSession]);

  // Build the 3D world for the chosen environment and run the frame loop.
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    let world: World | null = null;
    let raf = 0;
    let last = performance.now();
    let cancelled = false;
    let seenState: FieldState | null = null;
    let lastEvent = 0;
    let lastBolt = 0;
    let lastKey = "";
    let perf = 0;
    let lastJar = 0;
    let walkClock = 0;
    let steps = 0;
    import("./engine/World")
      .then(({ World }) => {
        if (cancelled) return;
        try {
          world = new World(el, env);
        } catch (e) {
          setLoadError(e instanceof Error ? e.message : "WebGL is not available.");
          return;
        }
        world.opts = { ...optsRef.current, weather: optsRef.current.weatherSel ?? "clear" };
        worldRef.current = world;
        // Clicking equipment while walking opens its page in the guide.
        world.onWalkClick = (aim) => {
          if (aim?.kind !== "equip" || !equip(aim.id)) return;
          world?.unlockPointer();
          window.dispatchEvent(new CustomEvent(EQUIP_EVENT, { detail: { id: aim.id } }));
        };
        const loop = (now: number) => {
          const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
          last = now;
          if (!pastRef.current) store.tick(dt);
          const st = store.state;
          const w = world!;
          if (st !== seenState) {
            seenState = st;
            lastEvent = st.events[0]?.id ?? 0;
            audio.markSeen(lastEvent);
            lastKey = "";
            recorder.clear();
          }
          recorder.sample(st);
          // New mission-log entries: sounds and camera kicks.
          const top = st.events[0];
          if (top && top.id > lastEvent) {
            const fresh = st.events.filter((e) => e.id > lastEvent).reverse();
            lastEvent = top.id;
            if (projectRef.current && !pastRef.current) pendingRef.current.push(...eventsToActivity(fresh, st));
            for (const e of fresh) {
              audio.event(e, st.env !== "onshore");
              if (e.tag === "kick") w.shake(0.45);
              if (e.tag === "incident") w.shake(0.9);
              if (e.tag === "twistoff") w.shake(0.7);
              if (e.tag === "stuck" || e.tag === "junk") w.shake(0.35);
            }
          }
          // Jar blows travel up the string.
          const ops = stringOps(st);
          if (ops.jar > 0.5 && !st.paused) {
            const n = Math.floor(st.clock / JAR_PERIOD + 0.18);
            if (n !== lastJar) {
              if (lastJar) w.shake(0.12);
              lastJar = n;
            }
          } else lastJar = 0;
          // Perforating guns rattle the camera.
          const pp = st.task?.id === "perforate" ? st.task.t / st.task.dur : 0;
          if ((perf < 0.42 && pp >= 0.42) || (perf < 0.5 && pp >= 0.5) || (perf < 0.56 && pp >= 0.56)) w.shake(0.8);
          perf = pp;
          if (w.lightning > lastBolt) {
            lastBolt = w.lightning;
            audio.thunder(0.3 + Math.random() * 2.2);
          }
          const o = optsRef.current;
          const weatherNow = o.weatherSel ?? st.weather.kind;
          w.opts = { xray: o.xray, night: o.night, labels: o.labels, cinematic: o.cinematic, preview: o.preview, quality: o.quality, weather: weatherNow };
          w.update(st, dt);
          audio.update(st, dt, w.listen(), o.night ? 1 : 0, weatherNow);
          if (w.walking) {
            if (w.steps !== steps) {
              steps = w.steps;
              audio.step((w.walkPose?.y ?? 0) > 0.7);
            }
            walkClock -= dt;
            if (walkClock <= 0) {
              walkClock = 0.1;
              setWalk({ aim: w.aim, yaw: w.walkPose?.yaw ?? 0, locked: w.walkLocked });
            }
          }
          // Save on every milestone.
          const key = `${st.stage}|${Object.keys(st.done).length}|${st.task?.id ?? ""}|${st.paused}|${st.prod.ended}|${st.drill.casingSet}`;
          if (key !== lastKey) {
            if (lastKey) saveRef.current();
            lastKey = key;
          }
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
  }, [env, store, audio, recorder]);

  useEffect(() => () => audio.dispose(), [audio]);

  useEffect(() => {
    optsRef.current = { xray, night, labels, weatherSel, cinematic, preview, quality };
  }, [xray, night, labels, weatherSel, cinematic, preview, quality]);

  useEffect(() => {
    audio.setVolume(ui.volume, ui.muted);
  }, [audio, ui.volume, ui.muted]);

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const setPanelPos = useCallback(
    (id: string, pos: PanelPos) => setUi((prev) => ({ ...DEFAULT_UI, ...prev, panels: { ...(prev?.panels ?? {}), [id]: pos } })),
    [setUi],
  );
  const resetLayout = useCallback(() => setUi((prev) => ({ ...DEFAULT_UI, ...prev, panels: {} })), [setUi]);
  const toggleMute = useCallback(() => {
    audio.unlock();
    setUi((prev) => ({ ...DEFAULT_UI, ...prev, muted: !(prev?.muted ?? false) }));
  }, [setUi, audio]);

  const exitWalk = useCallback(() => {
    const w = worldRef.current;
    if (w?.walking) w.exitWalk(store.state);
    setWalk(null);
  }, [store]);

  const enterWalk = useCallback(() => {
    const w = worldRef.current;
    if (!w || !w.enterWalk(store.state, "gate")) return;
    w.lockPointer();
    setGuideOpen(false);
    setWalk({ aim: null, yaw: 0, locked: false });
  }, [store]);

  const goCam = useCallback(
    (id: CameraId) => {
      if (worldRef.current?.walking) exitWalk();
      worldRef.current?.goTo(id, store.state);
      setCam({ id, n: store.state.view.n });
    },
    [store, exitWalk],
  );

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.();
  }, []);

  const screenshot = useCallback(() => {
    const url = worldRef.current?.snapshot();
    if (!url) return;
    const st = store.state;
    const a = document.createElement("a");
    a.href = url;
    a.download = `field-life-${st.env}-${st.stage}-day${Math.floor(st.day)}.png`;
    a.click();
    audio.click();
  }, [store, audio]);

  const cycleWeather = useCallback(() => setWeatherSel((w) => (w === null ? "clear" : w === "clear" ? "rain" : w === "rain" ? "storm" : null)), []);

  const cycleQuality = useCallback(() => setQuality((q) => (q === "auto" ? "high" : q === "high" ? "low" : "auto")), []);

  const clearPast = useCallback(() => {
    pastRef.current = null;
    liveRef.current = null;
    setPast(null);
  }, []);

  const freshView = useCallback(() => {
    exitWalk();
    setCam(null);
    setXray(null);
    setConfirmRestart(false);
  }, [exitWalk]);

  const openProject = useCallback(
    (id: string) => {
      audio.unlock();
      endSession();
      clearPast();
      const run = loadProjectRun(id);
      if (!run) return;
      if (demo && run.env !== "onshore") return;
      run.started = true;
      beginTracking(id, run);
      store.load(run);
      setActivity(null);
      freshView();
    },
    [store, audio, demo, endSession, clearPast, beginTracking, freshView],
  );

  const createNew = useCallback(
    (name: string, e: Env) => {
      audio.unlock();
      endSession();
      clearPast();
      const run = initialState(demo ? "onshore" : e);
      run.started = true;
      const meta = createProject(name, run.env, run);
      beginTracking(meta.id, run);
      store.load(run);
      freshView();
    },
    [store, audio, demo, endSession, clearPast, beginTracking, freshView],
  );

  /** Back to the projects screen: the campaign stays saved where it is. */
  const leaveProject = useCallback(() => {
    endSession();
    clearPast();
    projectRef.current = null;
    setProjectId(null);
    store.reset(store.state.env);
    freshView();
  }, [store, endSession, clearPast, freshView]);

  /** Start the open project's campaign over (its history is kept). */
  const restart = useCallback(() => {
    const id = projectRef.current;
    const run = initialState(store.state.env);
    run.started = true;
    if (id) {
      endSession();
      saveProject(id, run);
      addActivity(id, [{ at: new Date().toISOString(), kind: "session", text: "Started the campaign over" }]);
      beginTracking(id, run);
    }
    store.load(run);
    freshView();
  }, [store, endSession, beginTracking, freshView]);

  /** Show a project as it was when a snapshot was taken, without touching the live campaign. */
  const viewPast = useCallback(
    (p: ProjectMeta, snap: Snapshot) => {
      const run = restoreSnapshot(snap);
      if (!run) return;
      if (!pastRef.current) {
        endSession();
        liveRef.current = projectRef.current ? { id: projectRef.current, run: store.state } : null;
      }
      run.started = true;
      run.paused = true;
      const next = { snap, project: p };
      pastRef.current = next;
      setPast(next);
      setActivity(null);
      store.load(run);
      freshView();
    },
    [store, endSession, freshView],
  );

  const backToNow = useCallback(() => {
    const live = liveRef.current;
    const env0 = pastRef.current?.snap.run.env ?? store.state.env;
    clearPast();
    if (live) {
      beginTracking(live.id, live.run);
      store.load(live.run);
    } else store.reset(env0);
    freshView();
  }, [store, clearPast, beginTracking, freshView]);

  /** Continue the project from the snapshot being looked at. */
  const rewind = useCallback(() => {
    const p = pastRef.current;
    if (!p) return;
    clearPast();
    const run = rewindProject(p.project.id, p.snap);
    if (!run) return backToNow();
    run.started = true;
    run.paused = true;
    beginTracking(p.project.id, run);
    store.load(run);
    freshView();
  }, [store, clearPast, beginTracking, freshView, backToNow]);

  // Clicking a label or a piece of equipment in the scene opens its page in the guide.
  useEffect(() => {
    const onEquip = (e: Event) => {
      const id = (e as CustomEvent<{ id: string }>).detail?.id;
      if (!id) return;
      setGuideId(id);
      setGuideOpen(true);
      setHud(true);
    };
    window.addEventListener(EQUIP_EVENT, onEquip);
    return () => window.removeEventListener(EQUIP_EVENT, onEquip);
  }, []);
  const openGuideItem = useCallback((id: string | null) => {
    setGuideId(id);
    worldRef.current?.select(id);
  }, []);
  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    worldRef.current?.select(null);
  }, []);
  const showInWorld = useCallback((id: string) => {
    const w = worldRef.current;
    if (!w) return false;
    const ok = w.focusEquip(id);
    if (ok) setCam(null);
    return ok;
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      audio.unlock();
      const st = store.state;
      // Walking: the keys move the walker. Q steps back out to the orbit camera.
      if (worldRef.current?.walking && e.key !== "Escape") {
        if (e.key.toLowerCase() === "q") exitWalk();
        return;
      }
      if (e.key === "Escape") {
        setHelp(false);
        setActivity(null);
        closeGuide();
        setHud(true);
        setConfirmRestart(false);
        return;
      }
      if (e.code === "Space") {
        if (!st.started || pastRef.current) return;
        e.preventDefault();
        store.act((x) => void (x.paused = !x.paused));
        return;
      }
      const c = CAMERAS.find((x) => x.key === e.key);
      if (c) return goCam(c.id);
      const k = e.key.toLowerCase();
      if (k === "x") setXray((v) => (v === null ? !(worldRef.current?.cameraMode === "rig" || worldRef.current?.cameraMode === "facility") : !v));
      else if (k === "l") setLabels((v) => !v);
      else if (k === "e" && st.started) {
        if (guideOpen) closeGuide();
        else setGuideOpen(true);
      }
      else if (k === "n") setNight((v) => !v);
      else if (k === "f") toggleFull();
      else if (k === "w") cycleWeather();
      else if (k === "c") setCinematic((v) => !v);
      else if (k === "g") cycleQuality();
      else if (k === "m") toggleMute();
      else if (k === "h") setHud((v) => !v);
      else if (k === "p") screenshot();
      else if (e.key === "?") setHelp((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, goCam, toggleFull, cycleWeather, cycleQuality, toggleMute, screenshot, audio, guideOpen, closeGuide, exitWalk]);

  const activeCam = cam && cam.n === s.view.n ? cam.id : s.view.id;
  const autoXray = activeCam !== "rig" && activeCam !== "facility";
  const xrayOn = xray ?? autoXray;
  const alarm = s.started ? alarmOf(s) : null;
  const si = stageIndex(s.stage);
  const W = WEATHER.find((x) => x.id === (weatherSel ?? s.weather.kind))!;
  const showHud = s.started && hud;
  const logItems: FieldEvent[] = s.events.slice(0, logOpen ? 25 : 3);

  return (
    <div
      ref={rootRef}
      onPointerDown={() => audio.unlock()}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("button")) audio.click();
      }}
      className={cn("relative min-h-[560px] overflow-hidden bg-[#06080b] text-white", demo ? "h-dvh" : "h-[calc(100dvh-57px)] lg:h-dvh")}
    >
      <style>{`@keyframes fl-pop{0%{transform:translateY(-10px) scale(.96);opacity:0}100%{transform:none;opacity:1}}@keyframes fl-flash{0%,100%{opacity:0}50%{opacity:.35}}`}</style>
      <div ref={viewRef} className="absolute inset-0 isolate" />
      {alarm?.tone === "alarm" && !s.paused && <div className="pointer-events-none absolute inset-0 z-[5] animate-[fl-flash_1.1s_ease-in-out_infinite] shadow-[inset_0_0_120px_rgba(220,40,40,0.9)]" />}
      {loadError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6">
          <Glass className="max-w-md p-5 text-[14px]">
            <div className="font-semibold">The 3D scene could not start</div>
            <p className="mt-1 text-white/65">{loadError} Field Life needs a browser with WebGL enabled.</p>
          </Glass>
        </div>
      )}

      {!s.started && (
        <ProjectsHub
          index={index}
          env={env}
          onEnv={(e) => store.reset(demo ? "onshore" : e)}
          onCreate={createNew}
          onOpen={openProject}
          onRename={renameProject}
          onDuplicate={(id) => void duplicateProject(id)}
          onDelete={deleteProject}
          onActivity={() => setActivity({ focus: null })}
          records={records}
          demo={demo}
        />
      )}

      {s.started && !hud && (
        <button
          type="button"
          onClick={() => setHud(true)}
          className="absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-[11.5px] font-medium text-white/70 backdrop-blur hover:text-white"
        >
          Photo mode · press H or click to show the HUD
        </button>
      )}

      {showHud && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-2 p-2 sm:p-3">
          {/* Top bar */}
          <div className="flex flex-wrap items-start gap-2">
            <Glass className="flex items-center gap-2 px-3 py-2">
              {(() => {
                const Icon = ENV_ICON[env];
                return <Icon className="size-4 text-[#ff9a5c]" />;
              })()}
              <div className="max-w-[11rem] leading-tight">
                <div className="truncate text-[12.5px] font-semibold">{past?.project.name ?? project?.name ?? "Field Life"}</div>
                <div className="truncate text-[10.5px] text-white/55">{ENVS[env].title}</div>
              </div>
              <HudButton title="All projects" className="ml-1 px-2" onClick={leaveProject}>
                <FolderOpen className="size-3.5" />
              </HudButton>
              <HudButton title="Activity log and history" className="px-2" onClick={() => setActivity({ focus: past?.project.id ?? projectId })}>
                <CalendarDays className="size-3.5" />
              </HudButton>
              {past ? null : confirmRestart ? (
                <div className="ml-1 flex items-center gap-1">
                  <span className="text-[11px] text-white/70">Start over?</span>
                  <HudButton tone="alarm" className="animate-none px-2" onClick={restart}>
                    Yes
                  </HudButton>
                  <HudButton className="px-2" onClick={() => setConfirmRestart(false)}>
                    No
                  </HudButton>
                </div>
              ) : (
                <HudButton title="Start this campaign over" className="px-2" onClick={() => (s.prod.ended ? restart() : setConfirmRestart(true))}>
                  <RotateCcw className="size-3.5" />
                </HudButton>
              )}
            </Glass>
            <Glass className="order-3 flex min-w-0 flex-1 basis-full items-center gap-1 overflow-x-auto px-2 py-2 xl:order-none xl:basis-auto">
              {STAGES.map((st, i) => {
                const isDone = i < si || (i === si && stageComplete(s) && st.id !== "produce");
                const cur = i === si;
                return (
                  <div key={st.id} className="flex min-w-fit items-center gap-1" title={st.summary}>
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
              {project && !past && (
                <div className="hidden items-center gap-1 text-[10.5px] text-white/45 2xl:flex" title={demo ? "Progress auto-saves in this browser" : "Progress auto-saves to your account"}>
                  <Save className="size-3" /> {new Date(project.updatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                </div>
              )}
              <div className={cn("flex items-center gap-1", past && "hidden")}>
                <HudButton title={s.paused ? "Resume (Space)" : "Pause (Space)"} active={s.paused} className="px-2" onClick={() => act((x) => void (x.paused = !x.paused))}>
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

          {past && <PastBanner snap={past.snap} project={past.project.name} onBack={backToNow} onRewind={rewind} />}
          {alarm && !past && (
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
          {!alarm && <Toast s={s} />}
          {s.paused && !past && (
            <div className="flex justify-center">
              <div className="pointer-events-auto rounded-lg bg-black/60 px-3 py-1 text-[12px] font-semibold text-white/80">Paused · press Space</div>
            </div>
          )}

          {/* Side panels */}
          <div className="relative flex min-h-0 flex-1 items-start justify-between gap-2">
            <DragPanel
              id="mission"
              title="Phase"
              right={<span className="font-mono text-[10.5px] text-white/45">{si + 1} / 7</span>}
              pos={ui.panels.mission}
              onPos={setPanelPos}
              bounds={rootRef}
              front={front === "mission"}
              onFront={setFront}
              className={cn("w-full sm:w-[330px]", panel !== "mission" && "max-md:hidden")}
            >
              <Mission s={s} act={act} onPreview={setPreview} />
            </DragPanel>
            <DragPanel
              key={s.stage}
              id="instruments"
              title={INSTRUMENT_TITLE[s.stage]}
              right={<Gauge className="size-3.5 text-white/35" />}
              pos={ui.panels.instruments}
              onPos={setPanelPos}
              bounds={rootRef}
              front={front === "instruments"}
              onFront={setFront}
              className={cn("w-full sm:w-[360px]", panel !== "instruments" && "max-md:hidden")}
            >
              <Instruments s={s} version={version} act={act} recorder={recorder} />
            </DragPanel>
          </div>

          {/* Bottom bar */}
          <div className="flex flex-wrap items-end gap-2">
            <DragPanel
              id="log"
              title="Mission log"
              right={
                <button type="button" onClick={() => setLogOpen((v) => !v)} className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-white/50 hover:bg-white/10 hover:text-white">
                  {logOpen ? "Less" : "All"}
                </button>
              }
              pos={ui.panels.log}
              onPos={setPanelPos}
              bounds={rootRef}
              front={front === "log"}
              onFront={setFront}
              className={cn("w-full sm:w-[420px]", logOpen ? "flex max-h-[40vh]" : "hidden lg:flex")}
            >
              <ul className="space-y-0.5 px-3 pb-2">
                {logItems.map((e, i) => (
                  <li key={e.id} className={cn("flex gap-2 text-[11.5px] leading-snug", !logOpen && i > 0 && "opacity-60")}>
                    <span className="shrink-0 font-mono text-white/45">{e.at}</span>
                    <span className={cn(e.kind === "alarm" ? "text-[#ff8a8a]" : e.kind === "warn" ? "text-[#ffc14d]" : e.kind === "good" ? "text-[#7fe7a2]" : "text-white/80")}>{e.text}</span>
                  </li>
                ))}
                {s.events.length === 0 && <li className="text-[11.5px] text-white/45">Events appear here as the campaign unfolds.</li>}
              </ul>
            </DragPanel>
            <Glass className="mx-auto flex flex-wrap items-center justify-center gap-1 px-2 py-1.5">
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
                  <HudButton key={c.id} active={!walk && activeCam === c.id} title={`${c.label} (${c.key})`} onClick={() => goCam(c.id)}>
                    <Icon className="size-3.5" />
                    <span className="hidden 2xl:inline">{c.label}</span>
                  </HudButton>
                );
              })}
              {env === "onshore" && (
                <HudButton
                  active={!!walk}
                  disabled={!walk && !s.done.movein}
                  title={walk ? "Stop walking (Q)" : s.done.movein ? "Walk the location in first person" : "Walk the location once the rig has moved in"}
                  onClick={walk ? exitWalk : enterWalk}
                >
                  <Footprints className="size-3.5" />
                  <span className="hidden xl:inline">Walk</span>
                </HudButton>
              )}
              <div className="mx-1 h-5 w-px bg-white/15 max-sm:hidden" />
              <HudButton active={xrayOn} title="X-ray: open the cutaway (X)" onClick={() => setXray(!xrayOn)}>
                {xrayOn ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              </HudButton>
              <HudButton active={labels} title="Labels (L)" onClick={() => setLabels((v) => !v)} className="max-sm:hidden">
                <Tag className="size-3.5" />
              </HudButton>
              <HudButton active={guideOpen} title="Equipment guide (E)" onClick={() => (guideOpen ? closeGuide() : setGuideOpen(true))}>
                <BookOpen className="size-3.5" />
                <span className="hidden xl:inline">Guide</span>
              </HudButton>
              <HudButton active={night} title="Night shift (N)" onClick={() => setNight((v) => !v)}>
                {night ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
              </HudButton>
              <HudButton active={weatherSel !== null} title={`Weather: ${weatherSel ? W.label : `auto (${W.label.toLowerCase()})`} (W)`} onClick={cycleWeather}>
                {weatherSel ? <W.icon className="size-3.5" /> : <CloudSun className="size-3.5" />}
                {s.weather.kind === "storm" && weatherSel === null && <span className="size-1.5 rounded-full bg-[#ffc14d]" />}
              </HudButton>
              <HudButton active={cinematic} title="Cinematic orbit (C)" onClick={() => setCinematic((v) => !v)} className="max-sm:hidden">
                <Video className="size-3.5" />
              </HudButton>
              <div className="mx-1 h-5 w-px bg-white/15 max-sm:hidden" />
              <div className="flex items-center gap-1">
                <HudButton active={!ui.muted} title={ui.muted ? "Unmute (M)" : "Mute (M)"} onClick={toggleMute}>
                  {ui.muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                </HudButton>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ui.muted ? 0 : ui.volume}
                  aria-label="Volume"
                  onChange={(e) => {
                    audio.unlock();
                    const v = Number(e.target.value);
                    setUi((prev) => ({ ...DEFAULT_UI, ...prev, volume: v, muted: v === 0 }));
                  }}
                  className="hidden h-1 w-16 cursor-pointer accent-[#ff7a33] sm:block"
                />
              </div>
              <div className="mx-1 h-5 w-px bg-white/15 max-sm:hidden" />
              <HudButton title="Photo mode: hide the HUD (H)" onClick={() => setHud(false)} className="max-sm:hidden">
                <Aperture className="size-3.5" />
              </HudButton>
              <HudButton title="Save screenshot (P)" onClick={screenshot} className="max-sm:hidden">
                <ImageDown className="size-3.5" />
              </HudButton>
              <HudButton title="Reset panel layout" onClick={resetLayout} className="max-md:hidden">
                <LayoutGrid className="size-3.5" />
              </HudButton>
              <HudButton
                active={quality !== "auto"}
                title={`Graphics: ${quality === "auto" ? "automatic" : quality} (G)`}
                onClick={cycleQuality}
                className="max-md:hidden"
              >
                <Settings2 className="size-3.5" />
                {quality !== "auto" && <span className="text-[10.5px]">{quality === "high" ? "High" : "Low"}</span>}
              </HudButton>
              <HudButton title="Shortcuts (?)" onClick={() => setHelp(true)} className="max-md:hidden">
                <Keyboard className="size-3.5" />
              </HudButton>
              <HudButton title="Fullscreen (F)" onClick={toggleFull} className="max-sm:hidden">
                {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              </HudButton>
              <HudButton title="Mission log" onClick={() => setLogOpen((v) => !v)} className="lg:hidden">
                <ScrollText className="size-3.5" />
              </HudButton>
            </Glass>
          </div>
        </div>
      )}

      {walk && s.started && (
        <>
          {walk.locked ? (
            <WalkCrosshair label={walk.aim?.kind === "equip" ? (equip(walk.aim.id)?.name ?? null) : null} sub={walk.aim?.kind === "equip" && equip(walk.aim.id) ? "Click for the guide" : undefined} />
          ) : (
            !guideOpen && <LookPrompt text="Click the scene to look around · WASD to walk · Q to stop" />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-16 z-10 hidden justify-center md:flex">
            <WalkCompass yaw={walk.yaw} />
          </div>
        </>
      )}
      {showHud && guideOpen && (
        <div className="pointer-events-none absolute inset-x-2 top-14 bottom-16 z-20 flex justify-end sm:right-3 sm:left-auto">
          <EquipGuide env={env} id={guideId} onId={openGuideItem} onClose={closeGuide} onShow={showInWorld} />
        </div>
      )}
      {help && <Help demo={demo} onClose={() => setHelp(false)} />}
      {s.prod.ended && hud && !past && (
        <Summary s={s} onNew={() => createNew(`${ENVS[env].name} campaign ${index.projects.filter((p) => p.env === env).length + 1}`, env)} onProjects={leaveProject} best={records[env]} />
      )}
      {activity && <ActivityView index={index} focus={activity.focus} canView={!loadError} onView={viewPast} onClose={() => setActivity(null)} />}
    </div>
  );
}
