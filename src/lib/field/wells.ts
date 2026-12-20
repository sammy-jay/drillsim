/*
 * Well geometry for the pad: slots, directional plans and trajectories through the folded
 * layers. All depths are feet below the mudline. `x` is the position on the cross-section in
 * scene units (FT_U units per foot), with the crest of the structure at x = 0.
 */

/** Scene units per foot on the cross-section, both ways, so well paths keep their true shape. */
export const FT_U = 0.032;

/** Anticline: layers deepen away from the crest. `r` is horizontal distance in scene units. */
export const FOLD_SIGMA = 175;
export function foldAmp(top: number) {
  return 60 + top * 0.08;
}
export function foldFactor(r: number) {
  return 1 - Math.exp(-(r * r) / (2 * FOLD_SIGMA * FOLD_SIGMA));
}
export function horizonDepth(top: number, r: number) {
  return top + foldAmp(top) * foldFactor(r);
}
/** Inverse of `horizonDepth`: the crest depth of the rock found at `tvd` a distance `r` away. */
export function crestDepth(tvd: number, r: number) {
  const g = foldFactor(r);
  return (tvd - 60 * g) / (1 + 0.08 * g);
}

/* ------------------------------------------------------------------ */
/* Plans                                                               */
/* ------------------------------------------------------------------ */

export type PlanId = "vertical" | "horizontal" | "flank" | "injector";

type PlanSpec = {
  id: PlanId;
  name: string;
  profile: string;
  blurb: string;
  role: "producer" | "injector";
  /** Wellhead slot, numbered 1-4 from left to right. */
  slot: number;
  slotX: number;
  dir: 1 | -1;
  /** Kick-off point, ft. */
  kop: number;
  /** Build rate, degrees per 100 ft. */
  dls: number;
  /** Final inclination, degrees. */
  inc: number;
  /** Horizontal section after landing, ft. */
  lateral: number;
  /** Crest depth at which the well reaches TD (ignored when there is a lateral). */
  tdGeo: number;
  /** Productivity relative to the vertical discovery well. */
  pi: number;
  /** Oil in place this well adds, relative to the discovery well's drainage area. */
  volume: number;
  color: string;
};

export type WellPlan = PlanSpec & {
  /** Casing points, ft MD. The last one is TD. */
  shoes: [number, number, number];
  perf: [number, number];
  packer: number;
  /** MD where the build ends. */
  eob: number;
  /** Horizontal displacement at TD, ft. */
  reach: number;
  tvd: number;
};

export type Point = { tvd: number; disp: number; inc: number };

const STEP = 10;
const MAX_MD = 15_000;
/** Crest depths of the casing seats: below the fresh-water sands, in the limestone above the seal. */
const SEATS = [1500, 7250] as const;

const SPECS: PlanSpec[] = [
  {
    id: "vertical",
    name: "Crest discovery well",
    profile: "Vertical",
    blurb: "Straight down to the crest, where the oil column is thickest. Cheap, simple and easy to log.",
    role: "producer",
    slot: 2,
    slotX: 0,
    dir: 1,
    kop: MAX_MD,
    dls: 0,
    inc: 0,
    lateral: 0,
    tdGeo: 9450,
    pi: 1,
    volume: 1,
    color: "#7cf4ff",
  },
  {
    id: "horizontal",
    name: "Horizontal producer",
    profile: "Horizontal · 2,500 ft lateral",
    blurb:
      "Kicks off below the limestone and builds to 90° inside the oil column, then stays in the pay for 2,500 ft. About three times the inflow of a vertical well, and lower drawdown so water cones in later. Long, hot and hard to keep clean.",
    role: "producer",
    slot: 3,
    slotX: 8,
    dir: 1,
    kop: 7160,
    dls: 3.2,
    inc: 90,
    lateral: 2500,
    tdGeo: 0,
    pi: 2.8,
    volume: 0.6,
    color: "#ffb35c",
  },
  {
    id: "flank",
    name: "Deviated flank producer",
    profile: "Build & hold · 26°",
    blurb:
      "Builds to 26° and holds a straight slant to the western flank, half a mile from the pad, to drain oil the crest well cannot reach. Cuttings start to settle on the low side of the hole, so flow matters more.",
    role: "producer",
    slot: 1,
    slotX: -8,
    dir: -1,
    kop: 2000,
    dls: 2.5,
    inc: 26,
    lateral: 0,
    tdGeo: 9400,
    pi: 1.3,
    volume: 0.45,
    color: "#b8f27c",
  },
  {
    id: "injector",
    name: "Water injector",
    profile: "Build & hold · 42°",
    blurb:
      "Reaches more than a mile out, below the oil-water contact. Produced and treated water is pumped in to hold the reservoir pressure up and sweep oil toward the producers. The 42° tangent sits in the worst angle range for hole cleaning.",
    role: "injector",
    slot: 4,
    slotX: 16,
    dir: 1,
    kop: 1700,
    dls: 2.5,
    inc: 42,
    lateral: 0,
    tdGeo: 9300,
    pi: 0,
    volume: 0.1,
    color: "#5aa9ff",
  },
];

/** Slot positions on the cross-section, left to right (slots 1-4). */
export const SLOTS = [-8, 0, 8, 16];

type Survey = { tvd: Float64Array; disp: Float64Array; inc: Float64Array };
const SURVEYS = {} as Record<PlanId, Survey>;
export const PLANS = {} as Record<PlanId, WellPlan>;

for (const spec of SPECS) {
  const n = MAX_MD / STEP + 1;
  const sv: Survey = { tvd: new Float64Array(n), disp: new Float64Array(n), inc: new Float64Array(n) };
  for (let i = 1; i < n; i++) {
    const md = i * STEP;
    const inc = Math.min(spec.inc, Math.max(0, ((md - spec.kop) / 100) * spec.dls));
    const mid = (((inc + sv.inc[i - 1]) / 2) * Math.PI) / 180;
    sv.inc[i] = inc;
    sv.tvd[i] = sv.tvd[i - 1] + Math.cos(mid) * STEP;
    sv.disp[i] = sv.disp[i - 1] + Math.sin(mid) * STEP;
  }
  SURVEYS[spec.id] = sv;
  const x = (i: number) => spec.slotX + spec.dir * sv.disp[i] * FT_U;
  const mdWhere = (test: (tvd: number, geo: number) => boolean) => {
    for (let i = 0; i < n; i++) if (test(sv.tvd[i], crestDepth(sv.tvd[i], x(i)))) return i * STEP;
    return MAX_MD;
  };
  const eob = spec.dls ? spec.kop + (spec.inc / spec.dls) * 100 : 0;
  const td = spec.lateral ? Math.round((eob + spec.lateral) / 10) * 10 : mdWhere((_, g) => g >= spec.tdGeo);
  const perf: [number, number] =
    spec.id === "vertical"
      ? [8830, 9040]
      : spec.lateral
        ? [Math.round(eob / 10) * 10 + 150, td - 120]
        : spec.role === "injector"
          ? [mdWhere((_, g) => g >= 8740), mdWhere((_, g) => g >= 9180)]
          : [mdWhere((t, g) => t >= 8810 && g >= 8725), mdWhere((t) => t >= 9040)];
  const last = Math.min(n - 1, Math.round(td / STEP));
  PLANS[spec.id] = {
    ...spec,
    eob,
    shoes: [mdWhere((_, g) => g >= SEATS[0]), mdWhere((_, g) => g >= SEATS[1]), td],
    perf,
    packer: spec.id === "vertical" ? 8650 : spec.lateral ? Math.round((eob - 500) / 10) * 10 : perf[0] - 180,
    reach: sv.disp[last],
    tvd: sv.tvd[last],
  };
}

export const PLAN_LIST = SPECS.map((p) => PLANS[p.id]);

/** TVD, displacement and inclination at a measured depth along the plan. */
export function pointOn(plan: PlanId, md: number): Point {
  const sv = SURVEYS[plan];
  const f = Math.min(sv.tvd.length - 1.001, Math.max(0, md / STEP));
  const i = Math.floor(f);
  const t = f - i;
  return {
    tvd: sv.tvd[i] + (sv.tvd[i + 1] - sv.tvd[i]) * t,
    disp: sv.disp[i] + (sv.disp[i + 1] - sv.disp[i]) * t,
    inc: sv.inc[i] + (sv.inc[i + 1] - sv.inc[i]) * t,
  };
}

/* ------------------------------------------------------------------ */
/* Holes                                                               */
/* ------------------------------------------------------------------ */

export type HolePoint = Point & {
  /** Position on the section, scene units. */
  x: number;
  /** Crest-equivalent depth: which rock this is. */
  geo: number;
};

/** Sideways offset of successive sidetracks from the original hole, scene units. */
const SIDE = [3.9, -3.9, 7.4, -7.4];
const sideOf = (k: number) => (k < 0 ? 0 : SIDE[k % SIDE.length]);

/** Where a hole goes: the plan, shifted sideways past each sidetrack kick-off point. */
export function holeAt(plan: PlanId, sidetracks: readonly number[], md: number): HolePoint {
  const w = PLANS[plan];
  const p = pointOn(plan, md);
  let off = 0;
  for (let k = 0; k < sidetracks.length; k++) {
    const u = Math.min(1, Math.max(0, (md - sidetracks[k]) / 650));
    off += (sideOf(k) - sideOf(k - 1)) * u * u * (3 - 2 * u);
  }
  const a = (p.inc * Math.PI) / 180;
  // Perpendicular to the path, away from the original hole (upward when horizontal).
  const flat = 1 - 0.4 * Math.sin(a);
  const x = w.slotX + w.dir * (p.disp * FT_U + off * Math.cos(a));
  const tvd = Math.max(0, p.tvd - (off * flat * Math.sin(a)) / FT_U);
  return { ...p, tvd, x, geo: Math.max(0, crestDepth(tvd, x)) };
}
