"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { ArrowLeft, Building2, Check, ClipboardCheck, Footprints, Gauge, LogOut, MapPin, RotateCcw, ShieldAlert, Siren, Timer, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import type { Aim, World } from "@/components/field/engine/World";
import type { HazardSet } from "@/components/field/engine/hazards";
import type { WalkSpot } from "@/components/field/engine/walk";
import { FieldAudio } from "@/components/field/engine/audio";
import { Glass } from "@/components/field/hud";
import { HudButton } from "@/components/field/controls";
import { EquipGuide } from "@/components/field/guide";
import { equip } from "@/lib/field/equipment";
import { useLocalStore } from "@/lib/localStore";
import { HAZARD, HUNT_COUNT, HUNT_SECONDS, pickHazards, scoreHunt, type HazardId, type HuntScore } from "@/lib/training/hazards";
import { TIME_SCALE, gaugesOf, newKickDrill, scoreKick, tickKick, viewState, type KickDrill, type KickScore } from "@/lib/training/kickDrill";
import { SHARE_KEY, type ResultInput } from "@/lib/training/results";
import { DrillerConsole } from "./DrillerConsole";
import { Compass, Crosshair, LookPrompt, MiniMap, type Pose } from "./WalkHud";
import { myWorkspaces, sendResult, type ShareTarget, type WorkspaceChoice } from "./share";

type Mode = "menu" | "walk" | "hunt" | "kick";

type Hunt = { ids: HazardId[]; found: HazardId[]; falseFlags: number; start: number; end: number | null; toast: { text: string; sub: string; good: boolean; at: number } | null };

type Outcome =
  | { kind: "hunt"; score: HuntScore; hunt: Hunt }
  | { kind: "kick"; score: KickScore; k: KickDrill }
  | null;

const NOW = () => performance.now() / 1000;

function fmtClock(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

function SharePicker({ share, onShare }: { share: ShareTarget | null; onShare: (t: ShareTarget | null) => void }) {
  const [list, setList] = useState<WorkspaceChoice[] | null | "loading" | "error">(null);
  const load = () => {
    setList("loading");
    void myWorkspaces().then((w) => setList(w ?? "error"));
  };
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-2">
        <Building2 className="size-4 text-[#ff9a5c]" />
        <span className="text-white/70">Instructor view:</span>
        {share ? (
          <span className="font-semibold text-white">results go to {share.name}</span>
        ) : (
          <span className="text-white/55">results stay on this device</span>
        )}
        <button type="button" onClick={list && list !== "error" ? () => setList(null) : load} className="ml-auto rounded-md px-2 py-1 text-[12px] font-semibold text-[#ff9a5c] hover:bg-white/10">
          {list && list !== "error" ? "Close" : share ? "Change" : "Choose a workspace"}
        </button>
      </div>
      {list === "loading" && <div className="mt-2 text-white/50">Loading your workspaces…</div>}
      {list === "error" && <div className="mt-2 text-[#ffb4b4]">Could not load your workspaces.</div>}
      {Array.isArray(list) && (
        <div className="mt-2 flex flex-col gap-1">
          {list.length === 0 && (
            <div className="text-white/60">
              You are not in a workspace yet.{" "}
              <Link href="/workspace" className="font-semibold text-[#ff9a5c] hover:underline">
                Create or join one
              </Link>
              .
            </div>
          )}
          {list.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                onShare({ id: w.id, name: w.name });
                setList(null);
              }}
              className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/10", share?.id === w.id && "bg-white/10")}
            >
              {share?.id === w.id ? <Check className="size-3.5 text-[#7fe7a2]" /> : <span className="size-3.5" />}
              <span className="font-medium text-white">{w.name}</span>
              <span className="text-[11px] text-white/45 capitalize">{w.role}</span>
            </button>
          ))}
          {share && (
            <button type="button" onClick={() => (onShare(null), setList(null))} className="rounded-md px-2 py-1.5 text-left text-white/60 hover:bg-white/10">
              Stop sending results
            </button>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-white/45">Owners and admins of the workspace see every member&apos;s scores, attempts and Field Life sessions on its Training panel. Members see their own.</p>
    </div>
  );
}

function Menu({ onStart, share, onShare }: { onStart: (m: Exclude<Mode, "menu">) => void; share: ShareTarget | null; onShare: (t: ShareTarget | null) => void }) {
  const cards: { id: Exclude<Mode, "menu">; icon: typeof Footprints; title: string; tag: string; text: string }[] = [
    { id: "walk", icon: Footprints, title: "Walk the rig", tag: "Free roam", text: "Walk the location at eye level: up the stairs to the drill floor, along the pit walkways, past the pumps and the BOP accumulator. Aim at any equipment and click to open its page in the guide." },
    { id: "hunt", icon: ShieldAlert, title: "Hazard hunt", tag: `Scored · ${HUNT_COUNT} hazards · ${HUNT_SECONDS / 60} min`, text: "Unsafe conditions have been left around the location. Find and flag them before the time runs out. A wrong flag costs accuracy points. Each hazard comes with the reason it matters and the fix." },
    { id: "kick", icon: Siren, title: "Kick drill", tag: "Scored · driller's console", text: "You are drilling the 8½\" hole when the bit enters a pressured sand. Spot the kick, space out, stop the pumps, flow check and shut the well in. Then read SIDPP and SICP and work out the kill mud weight." },
  ];
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-black/30 via-black/45 to-black/75 p-3 sm:p-6">
      <div className="w-full max-w-5xl">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div>
            <div className="text-[12px] font-semibold tracking-[0.18em] text-[#ff9a5c] uppercase">Field Life · Training</div>
            <h1 className="mt-1 text-[28px] leading-tight font-bold text-white sm:text-[34px]">On the rig, at human scale</h1>
            <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-white/70">
              Practice for the walk-rounds and well-control drills run on site. This is preparation and refresher training: it does not replace accredited well-control certification.
            </p>
          </div>
          <Link href="/field" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-3 text-[13px] font-medium text-white/85 hover:bg-white/10">
            <ArrowLeft className="size-4" /> Field Life campaigns
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onStart(c.id)}
              className="group flex flex-col rounded-2xl border border-white/12 bg-[#0c0e12]/80 p-4 text-left shadow-[0_14px_40px_rgba(0,0,0,0.5)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#ff7a33]/60"
            >
              <c.icon className="size-6 text-[#ff9a5c]" />
              <div className="mt-2 text-[17px] font-bold text-white">{c.title}</div>
              <div className="text-[11.5px] font-semibold text-white/50">{c.tag}</div>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-white/72">{c.text}</p>
              <span className="mt-3 inline-flex w-fit items-center rounded-lg bg-[#ff7a33] px-3 py-1.5 text-[12.5px] font-bold text-[#160a03] group-hover:bg-[#ff8d4d]">Start</span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          <SharePicker share={share} onShare={onShare} />
        </div>
        <p className="mt-3 text-[11.5px] text-white/45">Desktop: mouse and keyboard. WASD to walk, the mouse to look, Shift to hurry, Esc to free the mouse.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

function ResultCard({ outcome, sent, onAgain, onMenu }: { outcome: NonNullable<Outcome>; sent: string | null; onAgain: () => void; onMenu: () => void }) {
  const sc = outcome.score;
  const title = outcome.kind === "hunt" ? "Hazard hunt" : "Kick drill";
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-black/55 p-3 backdrop-blur-[2px]">
      <Glass className="w-full max-w-2xl p-5">
        <div className="flex items-start gap-3">
          <Trophy className={cn("mt-0.5 size-7", sc.passed ? "text-[#ffc14d]" : "text-white/40")} />
          <div>
            <div className="text-[12px] font-semibold tracking-wider text-white/50 uppercase">{title}</div>
            <div className="text-[30px] leading-none font-bold text-white">
              {sc.total}
              <span className="text-[16px] text-white/45"> / 100</span>
            </div>
            <div className={cn("mt-1 text-[13px] font-semibold", sc.passed ? "text-[#7fe7a2]" : "text-[#ffc14d]")}>{sc.passed ? "Pass (70 or more)" : "Not yet: 70 is a pass"}</div>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          {sc.parts.map((p) => (
            <div key={p.label}>
              <div className="flex justify-between text-[12.5px]">
                <span className="font-semibold text-white">{p.label}</span>
                <span className="font-mono text-white/70">
                  {p.got} / {p.max}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[#ff7a33]" style={{ width: `${(p.got / Math.max(1, p.max)) * 100}%` }} />
              </div>
              <div className="mt-0.5 text-[11.5px] text-white/55">{p.note}</div>
            </div>
          ))}
        </div>
        {outcome.kind === "kick" && outcome.score.faults.length > 0 && (
          <div className="mt-4">
            <div className="text-[12px] font-semibold tracking-wider text-white/50 uppercase">To work on</div>
            <ul className="mt-1 space-y-1 text-[12.5px] text-white/80">
              {outcome.score.faults.map((f) => (
                <li key={f.text} className="flex gap-2">
                  <span className="shrink-0 font-mono text-[#ff9a9a]">−{f.pts}</span>
                  {f.text}
                </li>
              ))}
            </ul>
          </div>
        )}
        {outcome.kind === "hunt" && (
          <div className="mt-4">
            <div className="text-[12px] font-semibold tracking-wider text-white/50 uppercase">Hazards on this round</div>
            <ul className="mt-1 max-h-[34vh] space-y-2 overflow-y-auto pr-1 text-[12.5px]">
              {outcome.hunt.ids.map((id) => {
                const h = HAZARD[id];
                const got = outcome.hunt.found.includes(id);
                return (
                  <li key={id} className="rounded-lg border border-white/8 bg-white/[0.03] p-2">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      {got ? <Check className="size-4 text-[#7fe7a2]" /> : <X className="size-4 text-[#ff8a8a]" />} {h.title}
                      <span className="ml-auto text-[11px] font-normal text-white/45">{h.where}</span>
                    </div>
                    <div className="mt-0.5 text-white/70">{h.why}</div>
                    <div className="mt-0.5 text-[#bfe9cf]">Fix: {h.fix}</div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onAgain} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ff7a33] px-3 text-[13px] font-bold text-[#160a03] hover:bg-[#ff8d4d]">
            <RotateCcw className="size-4" /> Try again
          </button>
          <button type="button" onClick={onMenu} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[13px] font-medium text-white/85 hover:bg-white/10">
            All scenarios
          </button>
          {sent && <span className="ml-auto text-[12px] text-white/55">{sent}</span>}
        </div>
      </Glass>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

export function TrainingApp() {
  const [audio] = useState(() => new FieldAudio());
  const viewRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<World | null>(null);
  const [calm] = useState(() => {
    const k = newKickDrill(7);
    k.lensTop = Infinity;
    return k;
  });
  const [mode, setMode] = useState<Mode>("menu");
  const modeRef = useRef<Mode>("menu");
  const [kick, setKick] = useState<KickDrill | null>(null);
  const kickRef = useRef<KickDrill | null>(null);
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const huntRef = useRef<Hunt | null>(null);
  const setRef = useRef<HazardSet | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [hud, setHud] = useState<{ aim: Aim | null; pose: Pose | null; locked: boolean; spots: WalkSpot[]; rigX: number; now: number }>({ aim: null, pose: null, locked: false, spots: [], rigX: 0, now: 0 });
  const [guide, setGuide] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [shareRaw, setShareRaw] = useLocalStore<ShareTarget | null>(SHARE_KEY, null);
  const share = shareRaw && typeof shareRaw.id === "string" ? shareRaw : null;
  const pitHist = useRef<number[]>([]);
  const [hist, setHist] = useState<number[]>([]);
  const inspected = useRef(new Set<string>());
  const walkStart = useRef(0);
  /** Latest handlers, for the frame loop and the scene's click callback. */
  const finishRef = useRef<() => void>(() => {});
  const onClickRef = useRef<(aim: Aim | null) => void>(() => {});

  const send = useCallback(
    (r: ResultInput) => {
      setSent(share ? `Sending to ${share.name}…` : "Not sent: choose a workspace on the scenarios screen to share results.");
      if (share) void sendResult(r, share).then((x) => setSent(x.text));
    },
    [share],
  );

  // The 3D scene and the frame loop.
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    let world: World | null = null;
    let raf = 0;
    let last = performance.now();
    let cancelled = false;
    let hudClock = 0;
    let histClock = 0;
    let steps = 0;
    let horn = 0;
    import("@/components/field/engine/World")
      .then(({ World }) => {
        if (cancelled) return;
        try {
          world = new World(el, "onshore");
        } catch (e) {
          setLoadError(e instanceof Error ? e.message : "WebGL is not available.");
          return;
        }
        worldRef.current = world;
        world.onWalkClick = (aim) => onClickRef.current(aim);
        const loop = (now: number) => {
          const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
          last = now;
          const w = world!;
          const m = modeRef.current;
          const k = m === "kick" && kickRef.current ? kickRef.current : calm;
          tickKick(k, dt);
          const view = viewState(k);
          w.opts = { xray: false, night: false, labels: true, weather: "clear", cinematic: m === "menu", preview: null, quality: "auto" };
          w.update(view, dt);
          audio.update(view, dt, w.listen(), 0, "clear");
          setRef.current?.update(now / 1000);
          // Footsteps, on steel above the pad and on gravel at ground level.
          if (w.steps !== steps) {
            steps = w.steps;
            audio.step((w.walkPose?.y ?? 0) > 0.7);
          }
          // Well-control alarm until the well is shut in.
          if (m === "kick" && k.alarmAt !== null && k.phase === "drilling") {
            horn -= dt;
            if (horn <= 0) {
              horn = 1.6;
              audio.klaxon();
            }
          }
          if (m === "kick") {
            histClock -= dt;
            if (histClock <= 0) {
              histClock = 0.5;
              pitHist.current.push(k.s.drill.pit);
              if (pitHist.current.length > 90) pitHist.current.shift();
            }
          }
          const h = huntRef.current;
          if (m === "hunt" && h && h.end === null && NOW() - h.start >= HUNT_SECONDS) finishRef.current();
          hudClock -= dt;
          if (hudClock <= 0) {
            hudClock = 0.1;
            setHud({ aim: w.aim, pose: w.walkPose, locked: w.walkLocked, spots: w.walkSpots(view), rigX: w.rigX(view), now: NOW() });
            if (m === "kick") setHist(pitHist.current.slice());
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
  }, [audio, calm]);

  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => {
    audio.setVolume(0.8, muted);
  }, [audio, muted]);

  const clearHazards = useCallback(() => {
    setRef.current?.dispose();
    setRef.current = null;
  }, []);

  const toMenu = useCallback(() => {
    const w = worldRef.current;
    if (w && modeRef.current === "walk") {
      const secs = NOW() - walkStart.current;
      if (secs > 30) send({ scenario: "walk", score: null, passed: null, seconds: secs, summary: `Inspected ${inspected.current.size} item${inspected.current.size === 1 ? "" : "s"}`, parts: [], faults: [] });
    }
    if (w) {
      w.exitWalk(viewState(calm));
      w.shot = null;
      w.goTo("rig", viewState(calm));
    }
    clearHazards();
    modeRef.current = "menu";
    kickRef.current = null;
    huntRef.current = null;
    setMode("menu");
    setKick(null);
    setHunt(null);
    setGuide(null);
    setOutcome(null);
  }, [calm, clearHazards, send]);

  const start = useCallback(
    async (m: Exclude<Mode, "menu">) => {
      audio.unlock();
      const w = worldRef.current;
      if (!w) return;
      setOutcome(null);
      setSent(null);
      setGuide(null);
      clearHazards();
      w.exitWalk(viewState(calm));
      w.shot = null;
      if (m === "kick") {
        const k = newKickDrill();
        kickRef.current = k;
        setKick(k);
        pitHist.current = [];
        setHist([]);
        const st = viewState(k);
        const x0 = w.rigX(st);
        // From the driller's side of the floor, in front of the mast legs, framed above the console.
        w.shot = { pos: new THREE.Vector3(x0 + 2, 10.3 + 2.1, 5.4), target: new THREE.Vector3(x0, 10.3 + 0.7, 0), near: 0.05, lift: 0.2, fov: 56 };
      } else if (m === "hunt") {
        const ids = pickHazards(Math.floor(Math.random() * 1e9));
        const { HazardSet } = await import("@/components/field/engine/hazards");
        const set = new HazardSet(ids, w.rigX(viewState(calm)));
        setRef.current = set;
        w.extras.add(set.group);
        const h: Hunt = { ids, found: [], falseFlags: 0, start: NOW(), end: null, toast: null };
        huntRef.current = h;
        setHunt(h);
        w.enterWalk(viewState(calm), "gate");
        w.lockPointer();
      } else {
        inspected.current = new Set();
        walkStart.current = NOW();
        w.enterWalk(viewState(calm), "gate");
        w.lockPointer();
      }
      modeRef.current = m;
      setMode(m);
    },
    [audio, calm, clearHazards],
  );

  const finishHunt = useCallback(() => {
    const h = huntRef.current;
    if (!h || h.end !== null) return;
    h.end = NOW();
    const secs = h.end - h.start;
    const sc = scoreHunt(h.found.length, h.ids.length, h.falseFlags, secs);
    worldRef.current?.unlockPointer();
    setOutcome({ kind: "hunt", score: sc, hunt: { ...h } });
    send({
      scenario: "hazard-hunt",
      score: sc.total,
      passed: sc.passed,
      seconds: secs,
      summary: `Found ${sc.found} of ${sc.of} hazards in ${fmtClock(secs)}${sc.falseFlags ? `, ${sc.falseFlags} false flag${sc.falseFlags === 1 ? "" : "s"}` : ""}`,
      parts: sc.parts,
      faults: h.ids.filter((id) => !h.found.includes(id)).map((id) => `Missed: ${HAZARD[id].title}`),
    });
  }, [send]);
  useEffect(() => {
    finishRef.current = finishHunt;
  }, [finishHunt]);

  const finishKick = useCallback(() => {
    const k = kickRef.current;
    if (!k) return;
    const sc = scoreKick(k);
    setOutcome({ kind: "kick", score: sc, k });
    send({
      scenario: "kick-drill",
      score: sc.total,
      passed: sc.passed,
      seconds: k.t / TIME_SCALE,
      summary:
        k.phase === "failed"
          ? `Well not shut in before ${Math.round(k.s.drill.influx)} bbl were taken`
          : `Pit gain ${sc.gain?.toFixed(1) ?? "—"} bbl at shut-in, reacted in ${sc.reactionSec === null ? "—" : `${Math.round(sc.reactionSec)} s`}${sc.beforeAlarm ? " (before the alarm)" : ""}`,
      parts: sc.parts,
      faults: sc.faults.map((f) => f.text),
    });
  }, [send]);

  // A failed drill ends on its own.
  const failed = kick?.phase === "failed";
  useEffect(() => {
    if (failed && !outcome) {
      const id = window.setTimeout(() => finishKick(), 2500);
      return () => window.clearTimeout(id);
    }
  }, [failed, outcome, finishKick]);

  // Clicks in the scene while walking: inspect equipment, or flag a hazard.
  const onClick = useCallback(
    (aim: Aim | null) => {
      const m = modeRef.current;
      const w = worldRef.current;
      if (m === "walk") {
        if (aim?.kind === "equip" && equip(aim.id)) {
          inspected.current.add(aim.id);
          w?.unlockPointer();
          setGuide(aim.id);
          audio.click();
        }
        return;
      }
      if (m !== "hunt") return;
      const h = huntRef.current;
      if (!h || h.end !== null) return;
      if (aim?.kind === "hazard" && !h.found.includes(aim.id as HazardId)) {
        const id = aim.id as HazardId;
        h.found = [...h.found, id];
        h.toast = { text: HAZARD[id].title, sub: HAZARD[id].why, good: true, at: NOW() };
        setRef.current?.markFound(id);
        audio.chime();
        setHunt({ ...h });
        if (h.found.length === h.ids.length) window.setTimeout(() => finishRef.current(), 1200);
      } else if (aim?.kind === "hazard") {
        h.toast = { text: "Already flagged", sub: HAZARD[aim.id as HazardId].title, good: true, at: NOW() };
        setHunt({ ...h });
      } else {
        h.falseFlags++;
        h.toast = { text: "Nothing unsafe there", sub: aim?.kind === "equip" && equip(aim.id) ? `${equip(aim.id)!.name} is in good order.` : "A wrong flag costs accuracy points.", good: false, at: NOW() };
        audio.warn();
        setHunt({ ...h });
      }
    },
    [audio],
  );
  useEffect(() => {
    onClickRef.current = onClick;
  }, [onClick]);

  // Esc while the mouse is free leaves the scenario's overlays alone; Q leaves the scenario.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape" && guide) setGuide(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guide]);

  const walking = mode === "walk" || mode === "hunt";
  const aim = hud.aim;
  const aimName = aim?.kind === "equip" ? (equip(aim.id)?.name ?? null) : null;
  const huntLeft = hunt ? HUNT_SECONDS - ((hunt.end ?? hud.now) - hunt.start) : 0;
  const toast = hunt?.toast && hud.now - hunt.toast.at < 4.5 ? hunt.toast : null;
  const g = kick ? gaugesOf(kick) : null;
  const marks = hunt ? hunt.found.map((id) => huntPos(id, hud.rigX)) : [];

  return (
    <div className="relative h-[calc(100dvh-57px)] min-h-[560px] overflow-hidden bg-[#06080b] text-white select-none lg:h-dvh" onPointerDown={() => audio.unlock()}>
      <div ref={viewRef} className="absolute inset-0 isolate" />
      {loadError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6">
          <Glass className="max-w-md p-5 text-[14px]">
            <div className="font-semibold">The 3D scene could not start</div>
            <p className="mt-1 text-white/65">{loadError} Training needs a browser with WebGL enabled.</p>
          </Glass>
        </div>
      )}

      {mode === "menu" && !loadError && <Menu onStart={(m) => void start(m)} share={share} onShare={setShareRaw} />}

      {walking && (
        <>
          {hud.locked ? (
            <Crosshair
              label={mode === "hunt" ? (aim?.kind === "hazard" ? (hunt?.found.includes(aim.id as HazardId) ? "Flagged" : "Click to flag") : null) : aimName}
              sub={mode === "walk" && aimName ? "Click for the guide" : undefined}
              tone={mode === "hunt" && aim?.kind === "hazard" ? (hunt?.found.includes(aim.id as HazardId) ? "found" : "hazard") : "default"}
            />
          ) : (
            !guide && !outcome && <LookPrompt text="Click the scene to look around · WASD to walk" />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center gap-2 p-2 sm:p-3">
            <div className="flex w-full items-start gap-2">
              <Glass className="flex items-center gap-2 px-3 py-2">
                {mode === "hunt" ? <ShieldAlert className="size-4 text-[#ff9a5c]" /> : <Footprints className="size-4 text-[#ff9a5c]" />}
                <div className="leading-tight">
                  <div className="text-[12.5px] font-semibold">{mode === "hunt" ? "Hazard hunt" : "Walk the rig"}</div>
                  <div className="text-[10.5px] text-white/55">{mode === "hunt" ? "Click: flag a hazard" : "Click equipment: open the guide"}</div>
                </div>
                <HudButton title="Leave (back to the scenarios)" className="ml-1 px-2" onClick={toMenu}>
                  <LogOut className="size-3.5" />
                </HudButton>
                <HudButton title={muted ? "Unmute" : "Mute"} className="px-2" onClick={() => setMuted((v) => !v)}>
                  {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                </HudButton>
              </Glass>
              <div className="mx-auto hidden md:block">{hud.pose && <Compass yaw={hud.pose.yaw} />}</div>
              {mode === "hunt" && hunt && (
                <Glass className="ml-auto flex items-center gap-3 px-3 py-2">
                  <div className="leading-tight">
                    <div className="text-[10px] text-white/45 uppercase">Found</div>
                    <div className="font-mono text-[15px] font-semibold tabular-nums">
                      {hunt.found.length} / {hunt.ids.length}
                    </div>
                  </div>
                  <div className="leading-tight">
                    <div className="text-[10px] text-white/45 uppercase">Time</div>
                    <div className={cn("flex items-center gap-1 font-mono text-[15px] font-semibold tabular-nums", huntLeft < 60 && "text-[#ff8a8a]")}>
                      <Timer className="size-3.5" /> {fmtClock(huntLeft)}
                    </div>
                  </div>
                  <HudButton tone="accent" onClick={finishHunt}>
                    <ClipboardCheck className="size-3.5" /> Finish
                  </HudButton>
                </Glass>
              )}
            </div>
            {toast && (
              <div className={cn("pointer-events-none max-w-lg rounded-xl px-4 py-2 text-center shadow-lg", toast.good ? "bg-[#123a24]/90" : "bg-[#3a1d12]/90")}>
                <div className={cn("text-[13.5px] font-bold", toast.good ? "text-[#7fe7a2]" : "text-[#ffb08a]")}>{toast.text}</div>
                <div className="text-[12px] text-white/75">{toast.sub}</div>
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute bottom-0 left-0 z-10 flex items-end gap-2 p-2 sm:p-3">
            <div className="flex flex-col gap-2">
              {!hud.locked && (
                <Glass className="max-w-[220px] p-2">
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider text-white/50 uppercase">
                    <MapPin className="size-3" /> Go to
                  </div>
                  <div className="flex flex-col">
                    {hud.spots.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          worldRef.current?.walkTo(viewState(calm), s.id);
                          worldRef.current?.lockPointer();
                        }}
                        className="rounded-md px-2 py-1 text-left text-[12.5px] text-white/85 hover:bg-white/10"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </Glass>
              )}
              <MiniMap
                pose={hud.pose}
                rigX={hud.rigX}
                spots={hud.locked ? [] : hud.spots}
                marks={marks}
                onSpot={(id) => {
                  worldRef.current?.walkTo(viewState(calm), id);
                  worldRef.current?.lockPointer();
                }}
              />
            </div>
          </div>
          <div className="pointer-events-none absolute right-0 bottom-0 z-10 hidden p-3 text-right text-[11.5px] leading-relaxed text-white/60 md:block">
            <div>
              <kbd className="rounded bg-white/10 px-1">W A S D</kbd> walk · <kbd className="rounded bg-white/10 px-1">Shift</kbd> hurry · mouse to look
            </div>
            <div>
              Click: {mode === "hunt" ? "flag a hazard" : "inspect"} · <kbd className="rounded bg-white/10 px-1">Esc</kbd> free the mouse
            </div>
          </div>
        </>
      )}

      {mode === "kick" && kick && g && (
        <>
          {g.pvtAlarm || g.flowAlarm ? <div className="pointer-events-none absolute inset-0 z-[5] animate-pulse shadow-[inset_0_0_140px_rgba(220,40,40,0.75)]" /> : null}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-2 p-2 sm:p-3">
            <Glass className="flex items-center gap-2 px-3 py-2">
              <Gauge className="size-4 text-[#ff9a5c]" />
              <div className="leading-tight">
                <div className="text-[12.5px] font-semibold">Kick drill · driller&apos;s position</div>
                <div className="text-[10.5px] text-white/55">8½&quot; hole · 11.6 ppg mud · land rig</div>
              </div>
              <HudButton title="Leave (back to the scenarios)" className="ml-1 px-2" onClick={toMenu}>
                <LogOut className="size-3.5" />
              </HudButton>
              <HudButton title={muted ? "Unmute" : "Mute"} className="px-2" onClick={() => setMuted((v) => !v)}>
                {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </HudButton>
            </Glass>
            {(g.pvtAlarm || g.flowAlarm || kick.phase === "failed") && (
              <div className="mx-auto flex items-center gap-2 rounded-xl bg-[#d03b3b] px-4 py-2 text-[13.5px] font-bold shadow-lg">
                <Siren className="size-4 animate-pulse" /> {kick.phase === "failed" ? "Well control incident" : g.pvtAlarm ? `PVT alarm · pit gain +${g.gain.toFixed(1)} bbl` : "Flow-out alarm"}
              </div>
            )}
            {kick.phase === "drilling" && !(g.pvtAlarm || g.flowAlarm) && (
              <Glass className="mx-auto hidden max-w-md px-3 py-2 text-[12px] text-white/75 md:block">Drilling ahead. Watch the pit volume, the flow-out and the ROP: a kick shows on the console before any alarm sounds.</Glass>
            )}
          </div>
          <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center p-2 sm:p-3">
            <DrillerConsole k={kick} g={g} hist={hist} onRecorded={finishKick} />
          </div>
        </>
      )}

      {guide && walking && (
        <div className="pointer-events-none absolute inset-x-2 top-16 bottom-3 z-20 flex justify-end sm:right-3 sm:left-auto">
          <EquipGuide env="onshore" id={guide} onId={(id) => (id ? setGuide(id) : setGuide(null))} onClose={() => setGuide(null)} onShow={() => false} />
        </div>
      )}

      {outcome && <ResultCard outcome={outcome} sent={sent} onAgain={() => void start(outcome.kind)} onMenu={toMenu} />}
    </div>
  );
}

/** Rough site-plan position of each hazard, for the found markers on the minimap. */
function huntPos(id: HazardId, x0: number): { x: number; z: number } {
  const at: Record<HazardId, [number, number]> = {
    "mud-spill": [x0 + 3, 2.4],
    "gas-bottles": [x0 + 12, -12.5],
    "open-grating": [39, -3.9],
    cable: [x0 - 19.9, 4.4],
    "no-hardhat": [35.4, -17.6],
    "blocked-escape": [x0 - 20, 3.6],
    "dropped-object": [x0 - 3, 6.4],
    "loose-pipe": [x0 + 12.2, -23],
    extinguisher: [50.8, -2.6],
    "oil-leak": [-24.3, -6.4],
    smoking: [33.5, -1],
  };
  const [x, z] = at[id];
  return { x, z };
}

