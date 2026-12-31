import * as THREE from "three";
import { World } from "@/components/field/engine/World";
import {
  SECTIONS,
  advanceStage,
  initialDrill,
  initialState,
  sectionEnd,
  tasksFor,
  type Env,
  type FieldState,
  type PlanId,
} from "@/lib/field/model";

/*
 * A Field Life world on autopilot for page heroes: the rig is drilling the intermediate hole
 * and the camera flies between the drill floor, the whole well and the bit. Nothing here is
 * interactive; the page drives it with a path position (0 = rig, 1 = bit) and the pointer.
 */

export type ShowcaseOptions = {
  env: Env;
  /** A switch of location has finished and the new one is on show. */
  onShown?: (env: Env) => void;
  plan?: PlanId;
  /** 0 = noon .. 1 = night. */
  night: number;
  quality?: "auto" | "high" | "low";
};

export type ShowcaseInput = {
  /** Position along the fly-through: 0 = rig, 0.5 = whole well, 1 = bit. `null` = play the loop. */
  path: number | null;
  /** Pointer, -1..1 from the centre of the view. */
  px: number;
  py: number;
  /** Freeze idle camera motion (reduced motion). */
  still: boolean;
  /** Jump straight to the path position instead of gliding (for single redrawn frames). */
  snap?: boolean;
};

const STAGES_BEFORE_DRILL = ["survey", "plan", "rigup"] as const;

/** A campaign that has reached the intermediate hole, drilling ahead. */
function drillingState(env: Env, plan: PlanId): FieldState {
  const s = initialState(env);
  s.started = true;
  s.drill = initialDrill(plan);
  while (STAGES_BEFORE_DRILL.includes(s.stage as (typeof STAGES_BEFORE_DRILL)[number])) {
    for (const t of tasksFor(s)) s.done[t.id] = true;
    if (!advanceStage(s)) break;
  }
  const d = s.drill;
  s.done["case-0"] = true;
  d.casingSet = 1;
  d.section = 1;
  d.depth = sectionEnd(d, 0) + 900;
  d.status = "drilling";
  d.wob = 32;
  d.rpm = 125;
  d.flow = SECTIONS[1].flowRange[1] - 40;
  d.mw = d.mwTarget = 9.5;
  d.cuttings = 0.08;
  s.events = [];
  s.view = { id: "section", n: 1 };
  return s;
}

type Key = { target: THREE.Vector3; r: number; elev: number; azim: number };

const ease = (x: number) => x * x * (3 - 2 * x);

/** Time-based loop through the shots: hold on the rig, pull out to the well, dive to the bit, return. */
const LOOP: [number, number][] = [
  [0, 0],
  [9, 0],
  [14, 0.5],
  [21, 0.5],
  [25, 1],
  [34, 1],
  [41, 0],
];
const LOOP_LEN = LOOP[LOOP.length - 1][0];

function loopPath(t: number) {
  const u = t % LOOP_LEN;
  for (let i = 1; i < LOOP.length; i++) {
    const [t1, v1] = LOOP[i];
    const [t0, v0] = LOOP[i - 1];
    if (u <= t1) return v0 + (v1 - v0) * ease((u - t0) / (t1 - t0));
  }
  return 0;
}

const planFor = (env: Env, plan?: PlanId) => plan ?? (env === "onshore" ? "flank" : "vertical");

export class Showcase {
  readonly world: World;
  private s: FieldState;
  private plan?: PlanId;
  /** The location asked for last; switches that finish after a newer request are not shown. */
  private wanted: Env;
  private shown = false;
  private disposed = false;
  /** Switches someone is waiting on, and background builds, in progress. */
  private switching = 0;
  private prefetching = 0;
  private onShown?: (env: Env) => void;
  private t = 0;
  private loopT = 0;
  private path = 0;
  private px = 0;
  private py = 0;
  private top: number;
  private bottom: number;
  private shot = { pos: new THREE.Vector3(), target: new THREE.Vector3() };

  constructor(container: HTMLElement, o: ShowcaseOptions) {
    this.plan = o.plan;
    this.wanted = o.env;
    this.onShown = o.onShown;
    this.s = drillingState(o.env, planFor(o.env, o.plan));
    // The site is built a piece at a time between frames, so the page stays responsive.
    this.world = new World(container, o.env, { defer: true });
    this.world.opts = {
      xray: false,
      night: o.night > 0.5,
      nightLevel: o.night,
      labels: false,
      weather: "clear",
      cinematic: false,
      preview: null,
      quality: o.quality ?? "auto",
      interactive: false,
    };
    this.world.shot = this.shot;
    const d = this.s.drill;
    this.top = sectionEnd(d, 0) + 150;
    this.bottom = sectionEnd(d, 1) - 250;
    void this.switchTo(o.env);
  }

  /**
   * Show another location. One seen before (or built in the background) swaps in at once;
   * otherwise the current one holds its last frame while the new one is built, so the GPU
   * can give the new one all its time.
   */
  setEnv(env: Env) {
    if (env === this.wanted) return;
    this.wanted = env;
    void this.switchTo(env);
  }

  /** Drop one rendering quality level; false when already at the lowest (or quality is fixed). */
  stepDown() {
    return this.world.stepDown();
  }

  /** Build other locations in the background, so switching to them later is instant. */
  prefetch(envs: Env[]) {
    this.prefetching++;
    return Promise.all(envs.map((env) => this.world.prepareEnv(env))).finally(() => {
      this.prefetching--;
    });
  }

  /** Holding its last frame for a switch: frames now say nothing about drawing speed. */
  get holding() {
    return this.switching > 0;
  }

  /** Building other locations in the background, which slows frames down a little. */
  get prefetchingNow() {
    return this.prefetching > 0;
  }

  private async switchTo(env: Env) {
    this.switching++;
    let ok: boolean;
    try {
      ok = await this.world.prepareEnv(env, true);
    } finally {
      this.switching--;
    }
    if (!ok || this.disposed || this.wanted !== env) return;
    const s = drillingState(env, planFor(env, this.plan));
    if (!this.world.showEnv(env)) return;
    this.s = s;
    this.top = sectionEnd(s.drill, 0) + 150;
    this.bottom = sectionEnd(s.drill, 1) - 250;
    // The camera jumps to the new rig rather than gliding across from the old one.
    this.snapNext = true;
    this.shown = true;
    this.onShown?.(env);
  }

  private snapNext = false;

  /** True once the scene draws: until then the page keeps showing its poster. */
  get ready() {
    return this.shown && this.world.ready;
  }

  /** Cut the loop back to its opening shot on the rig (for a still frame). */
  hold() {
    this.loopT = 0;
    this.path = 0;
  }

  set night(v: number) {
    this.world.opts = { ...this.world.opts, nightLevel: v, night: v > 0.5 };
  }

  /** Camera keys for the current bit position. */
  private keys(): [Key, Key, Key] {
    const [, rigT] = this.world.presetOf("rig", this.s);
    const [, bitT] = this.world.presetOf("section", this.s);
    const offshore = this.s.env !== "onshore";
    const rig = rigT.clone().add(new THREE.Vector3(0, offshore ? 14 : 10, 0));
    const bit = bitT.clone();
    const span = rig.distanceTo(bit);
    const mid = rig.clone().lerp(bit, 0.52);
    return [
      { target: rig, r: offshore ? 150 : 108, elev: 0.2, azim: 0.62 },
      { target: mid, r: Math.max(170, span * 0.95), elev: 0.1, azim: 0.32 },
      { target: bit, r: 62, elev: 0.08, azim: 0.22 },
    ];
  }

  update(dt: number, input: ShowcaseInput) {
    if (!this.shown || this.switching) return;
    const step = Math.max(0, Math.min(dt, 0.1));
    this.t += input.still ? 0 : step;
    this.s.clock += step;

    // Drill ahead: the block comes down a joint every half minute, and the hole starts over at the shoe.
    const d = this.s.drill;
    d.depth += step * 3.2;
    if (d.depth > this.bottom) d.depth = this.top;

    // Path: either the page's (scroll) or the loop, eased so jumps glide.
    let want = input.path;
    if (want === null) {
      this.loopT += input.still ? 0 : step;
      want = loopPath(this.loopT);
    }
    const snap = input.snap || this.snapNext;
    this.snapNext = false;
    this.path = snap ? want : this.path + (want - this.path) * Math.min(1, step * 3.2);
    this.px += (input.px - this.px) * Math.min(1, step * 2.5);
    this.py += (input.py - this.py) * Math.min(1, step * 2.5);

    const [a, b, c] = this.keys();
    const k = this.path;
    const [k0, k1, u] = k < 0.5 ? [a, b, ease(k / 0.5)] : [b, c, ease((k - 0.5) / 0.5)];
    const target = k0.target.clone().lerp(k1.target, u);
    const r = THREE.MathUtils.lerp(k0.r, k1.r, u);
    // Idle sway: a wide swing around the rig, a narrow one underground where only the cutaway face shows.
    const swing = THREE.MathUtils.lerp(0.42, 0.14, Math.min(1, k * 1.4));
    const azim = THREE.MathUtils.lerp(k0.azim, k1.azim, u) + Math.sin(this.t * 0.085) * swing + this.px * 0.16;
    const elev = THREE.MathUtils.lerp(k0.elev, k1.elev, u) + Math.sin(this.t * 0.11) * 0.025 - this.py * 0.06;
    const breathe = 1 + Math.sin(this.t * 0.07) * 0.04;
    this.shot.target.copy(target);
    this.shot.pos.set(
      target.x + Math.sin(azim) * Math.cos(elev) * r * breathe,
      target.y + Math.sin(elev) * r * breathe,
      target.z + Math.cos(azim) * Math.cos(elev) * r * breathe,
    );
    this.world.opts.xray = k > 0.28;
    this.world.update(this.s, step);
  }

  /** Live drilling numbers for overlays. */
  telemetry() {
    const d = this.s.drill;
    return { depth: d.depth, rpm: d.rpm, wob: d.wob, flow: d.flow, mw: d.mw };
  }

  dispose() {
    this.disposed = true;
    this.world.dispose();
  }
}
