/*
 * Field Life simulator: a whole oilfield campaign, from seismic acquisition to the end of
 * field life. Framework-free: the 3D world and the HUD both read the same mutable state.
 *
 * Depths are feet below the mudline (ground level onshore, seabed offshore). Displayed
 * measured depths add the rig's RKB-to-mudline distance. The models are deliberately
 * simplified for teaching: they reproduce the right trends and trade-offs, not field data.
 */

import { PLANS, PLAN_LIST, crestDepth, foldAmp, holeAt, horizonDepth, type HolePoint, type PlanId, type WellPlan } from "./wells";

export { FOLD_SIGMA } from "./wells";
export { PLANS, PLAN_LIST, crestDepth, foldAmp, horizonDepth };
export type { PlanId, WellPlan };

export type Env = "onshore" | "shallow" | "deep";
export type Weather = "clear" | "rain" | "storm";
export type StageId = "survey" | "plan" | "rigup" | "drill" | "evaluate" | "complete" | "produce";
export type ViewId = "overview" | "survey" | "rig" | "section" | "bit" | "facility" | "subsea";

/* ------------------------------------------------------------------ */
/* Environments                                                        */
/* ------------------------------------------------------------------ */

export type EnvDef = {
  id: Env;
  name: string;
  title: string;
  rig: string;
  blurb: string;
  waterDepthFt: number;
  /** Rotary kelly bushing to mudline, ft. */
  rkbFt: number;
  dayRate: number;
  surveyCost: number;
  facility: "EPF" | "FPSO";
  facilityName: string;
  facilityCapex: number;
  /** Oil in place drained by this well, stb. */
  stoiip: number;
  /** Productivity index, bbl/d/psi. */
  pi: number;
  oilCap: number;
  liquidCap: number;
  storageBbl: number;
  opexPerBbl: number;
  offload: string;
  espCost: number;
};

export const ENVS: Record<Env, EnvDef> = {
  onshore: {
    id: "onshore",
    name: "Onshore",
    title: "Onshore · Land rig",
    rig: "2,000 hp land rig",
    blurb: "A savanna lease in an onshore basin. Cheapest wells, trucked crude and an Early Production Facility (EPF) beside the pad.",
    waterDepthFt: 0,
    rkbFt: 28,
    dayRate: 42_000,
    surveyCost: 6_500_000,
    facility: "EPF",
    facilityName: "Early Production Facility",
    facilityCapex: 28_000_000,
    stoiip: 22_000_000,
    pi: 7,
    oilCap: 9_000,
    liquidCap: 14_000,
    storageBbl: 45_000,
    opexPerBbl: 11,
    offload: "Tanker trucks",
    espCost: 1_400_000,
  },
  shallow: {
    id: "shallow",
    name: "Offshore shelf",
    title: "Offshore · Jack-up (120 ft water)",
    rig: "Independent-leg jack-up",
    blurb: "Shallow continental shelf. A jack-up stands on the seabed; the well is finished on a small wellhead platform and produces to an FPSO.",
    waterDepthFt: 120,
    rkbFt: 225,
    dayRate: 165_000,
    surveyCost: 9_000_000,
    facility: "FPSO",
    facilityName: "Wellhead platform + FPSO",
    facilityCapex: 210_000_000,
    stoiip: 38_000_000,
    pi: 12,
    oilCap: 22_000,
    liquidCap: 32_000,
    storageBbl: 900_000,
    opexPerBbl: 15,
    offload: "Shuttle tanker",
    espCost: 9_000_000,
  },
  deep: {
    id: "deep",
    name: "Deepwater",
    title: "Offshore · Semi-submersible (4,500 ft water)",
    rig: "Moored semi-submersible",
    blurb: "Deepwater slope. A floating semi-sub is anchored over the location, the BOP sits on the seabed and a subsea tree ties back to an FPSO.",
    waterDepthFt: 4_500,
    rkbFt: 4_582,
    dayRate: 420_000,
    surveyCost: 14_000_000,
    facility: "FPSO",
    facilityName: "Subsea tree + FPSO",
    facilityCapex: 650_000_000,
    stoiip: 75_000_000,
    pi: 20,
    oilCap: 40_000,
    liquidCap: 60_000,
    storageBbl: 1_600_000,
    opexPerBbl: 18,
    offload: "Shuttle tanker",
    espCost: 28_000_000,
  },
};

/* ------------------------------------------------------------------ */
/* Stages                                                              */
/* ------------------------------------------------------------------ */

export const STAGES: { id: StageId; title: string; short: string; summary: string }[] = [
  { id: "survey", title: "Seismic survey", short: "Seismic", summary: "Send sound into the earth, record the echoes and image a trap." },
  { id: "plan", title: "Well planning", short: "Plan", summary: "Pick the location, design casing and mud, and get approval to spend." },
  { id: "rigup", title: "Mobilise & rig up", short: "Rig up", summary: "Bring the rig to location and get it ready to spud." },
  { id: "drill", title: "Drilling", short: "Drill", summary: "Make hole section by section, keep the well under control and case it." },
  { id: "evaluate", title: "Formation evaluation", short: "Evaluate", summary: "Log the well and flow-test the reservoir to prove the discovery." },
  { id: "complete", title: "Completion", short: "Complete", summary: "Turn the cased hole into a well that can produce safely for decades." },
  { id: "produce", title: "Production", short: "Produce", summary: "Process the crude, manage the reservoir and pay back the investment." },
];

/* ------------------------------------------------------------------ */
/* Geology                                                             */
/* ------------------------------------------------------------------ */

export type Lith = "clay" | "shale" | "sand" | "lime";

export type Formation = {
  id: string;
  name: string;
  top: number;
  base: number;
  lith: Lith;
  color: string;
  /** Relative drillability: higher drills faster. */
  drill: number;
  /** Pore pressure at top and base, ppg EMW. */
  pp: [number, number];
  /** Fracture gradient at top and base, ppg EMW. */
  fg: [number, number];
  permeable: boolean;
  gr: number;
  res: number;
};

export const FORMATIONS: Formation[] = [
  { id: "recent", name: "Recent sands & clays", top: 0, base: 1200, lith: "clay", color: "#b59d74", drill: 1.7, pp: [8.6, 8.7], fg: [11.4, 12.4], permeable: false, gr: 65, res: 1.4 },
  { id: "upper-shale", name: "Upper shale", top: 1200, base: 3800, lith: "shale", color: "#7d8792", drill: 1.0, pp: [8.7, 8.9], fg: [12.4, 14.0], permeable: false, gr: 105, res: 1.8 },
  { id: "aquifer", name: "Aquifer sandstone", top: 3800, base: 5600, lith: "sand", color: "#d6bd70", drill: 1.25, pp: [9.0, 9.1], fg: [14.0, 14.6], permeable: true, gr: 38, res: 0.8 },
  { id: "limestone", name: "Platform limestone", top: 5600, base: 7300, lith: "lime", color: "#8fb1c4", drill: 0.45, pp: [9.1, 9.2], fg: [14.6, 15.2], permeable: false, gr: 18, res: 70 },
  { id: "seal", name: "Overpressured shale (seal)", top: 7300, base: 8700, lith: "shale", color: "#5c6570", drill: 0.85, pp: [9.4, 11.5], fg: [15.2, 15.9], permeable: false, gr: 122, res: 1.1 },
  { id: "reservoir", name: "Reservoir sandstone", top: 8700, base: 9250, lith: "sand", color: "#e0b04c", drill: 1.35, pp: [11.3, 11.3], fg: [15.9, 16.1], permeable: true, gr: 28, res: 1.2 },
  { id: "lower-shale", name: "Lower shale", top: 9250, base: 12000, lith: "shale", color: "#474c54", drill: 0.5, pp: [11.2, 11.2], fg: [16.1, 16.6], permeable: false, gr: 115, res: 2 },
];

/** Fluid contacts at the crest well, ft below mudline. Contacts are flat; the layers are folded. */
export const RESERVOIR = { top: 8700, goc: 8800, owc: 9080, base: 9250, perfTop: 8830, perfBase: 9040, packer: 8650 };
export const TD = 9450;

/** Rock at a crest-equivalent depth (see `crestDepth`). */
export function formationAt(depth: number): Formation {
  return FORMATIONS.find((f) => depth >= f.top && depth < f.base) ?? FORMATIONS[FORMATIONS.length - 1];
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function interpOf(depth: number, pick: (f: Formation) => [number, number]) {
  const f = formationAt(depth);
  const t = Math.min(1, Math.max(0, (depth - f.top) / (f.base - f.top)));
  const [a, b] = pick(f);
  return lerp(a, b, t);
}
export const ppAt = (d: number) => interpOf(d, (f) => f.pp);
export const fgAt = (d: number) => interpOf(d, (f) => f.fg);

export type Section = {
  id: string;
  name: string;
  hole: number;
  holeLabel: string;
  casing: string;
  to: number;
  minFlow: number;
  flowRange: [number, number];
  mwRange: [number, number];
  casingDays: number;
  casingCost: number;
};

export const SECTIONS: Section[] = [
  { id: "surface", name: "Surface", hole: 17.5, holeLabel: '17-1/2"', casing: '13-3/8"', to: 1500, minFlow: 820, flowRange: [850, 1050], mwRange: [8.7, 9.0], casingDays: 2, casingCost: 450_000 },
  { id: "intermediate", name: "Intermediate", hole: 12.25, holeLabel: '12-1/4"', casing: '9-5/8"', to: 7250, minFlow: 640, flowRange: [680, 880], mwRange: [9.3, 9.6], casingDays: 3.5, casingCost: 1_650_000 },
  { id: "production", name: "Production", hole: 8.5, holeLabel: '8-1/2"', casing: '7"', to: TD, minFlow: 360, flowRange: [380, 500], mwRange: [11.6, 12.1], casingDays: 4, casingCost: 2_300_000 },
];

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

type PerEnv<T> = T | Partial<Record<Env, T>> & { default: T };

export type TaskDef = {
  id: string;
  stage: StageId;
  title: PerEnv<string>;
  button: PerEnv<string>;
  desc: PerEnv<string>;
  /** Animation length in real seconds at 1× speed. */
  dur: number;
  /** Calendar days the step takes. */
  days: number | ((s: FieldState) => number);
  /** Fixed spend, $. Rig-time tasks also pay the day rate. */
  cost?: number | ((s: FieldState) => number);
  rig?: boolean;
  envs?: Env[];
  /** Triggered by events instead of the stage checklist. */
  dynamic?: boolean;
  npt?: boolean;
  view?: ViewId;
};

export function pick<T>(v: PerEnv<T>, env: Env): T {
  if (v !== null && typeof v === "object" && "default" in (v as object)) {
    const o = v as Partial<Record<Env, T>> & { default: T };
    return o[env] ?? o.default;
  }
  return v as T;
}

export const TASKS: TaskDef[] = [
  // Survey
  {
    id: "acquire",
    stage: "survey",
    title: "Acquire 3D seismic",
    button: "Start acquisition",
    desc: {
      default:
        "Vibroseis trucks press a steel pad into the ground and sweep it through a range of frequencies. The sound travels down, bounces off every boundary between rock layers, and thousands of geophones record the echoes. Watch the wavefronts reflect off each layer.",
      shallow:
        "A survey vessel tows air guns and kilometres of hydrophone streamers. Every few seconds the guns release a bubble of compressed air; the pulse reflects off each rock boundary and the streamers record the returning echoes.",
      deep: "A survey vessel tows air guns and kilometres of hydrophone streamers. Every few seconds the guns release a bubble of compressed air; the pulse crosses 4,500 ft of water, reflects off each rock boundary and returns to the streamers.",
    },
    dur: 16,
    days: 45,
    cost: (s) => ENVS[s.env].surveyCost,
    view: "survey",
  },
  {
    id: "process",
    stage: "survey",
    title: "Process the data",
    button: "Process & migrate",
    desc: "Raw records are noisy. Processing sorts millions of traces, corrects for travel time, stacks them to cancel noise and migrates each reflection back to where it really came from. The blurred image sharpens into rock layers.",
    dur: 6,
    days: 60,
    cost: 1_200_000,
    view: "section",
  },
  {
    id: "interpret",
    stage: "survey",
    title: "Interpret the prospect",
    button: "Map the trap",
    desc: "Geoscientists pick each horizon and map it in 3D. The layers bend up into a dome: an anticline. Hydrocarbons migrating up from the source rock are trapped at its crest beneath the overpressured shale seal. Note the flat spot: a fluid contact.",
    dur: 6,
    days: 30,
    cost: 400_000,
    view: "section",
  },
  // Plan
  {
    id: "spot",
    stage: "plan",
    title: "Spot the well location",
    button: "Spot on the crest",
    desc: "The well goes on the crest of the structure, where the oil column is thickest. A vertical well keeps this first well simple, cheap and easy to log.",
    dur: 4,
    days: 10,
    cost: 300_000,
    view: "section",
  },
  {
    id: "design",
    stage: "plan",
    title: "Design casing & mud",
    button: "Design the well",
    desc: "Pore pressure (pushing out) and fracture gradient (the rock's breaking point) set the mud-weight window. Each casing string is set before the window closes: surface casing protects fresh water, intermediate casing covers weak rock before the overpressured seal, production casing isolates the reservoir.",
    dur: 4,
    days: 20,
    cost: 250_000,
    view: "section",
  },
  {
    id: "permits",
    stage: "plan",
    title: "Approve the AFE & permits",
    button: "Approve & permit",
    desc: "The Authority for Expenditure sets the budget for the well. Regulators approve the drilling programme, the emergency response plan and the environmental plan before the rig can move.",
    dur: 3,
    days: 45,
    cost: 500_000,
    view: "overview",
  },
  // Rig up: onshore
  {
    id: "pad",
    stage: "rigup",
    envs: ["onshore"],
    title: "Build the location",
    button: "Build pad & cellar",
    desc: "Bulldozers level and compact a gravel pad big enough for the rig, mud tanks, pipe racks and camp. A concrete cellar is dug under the well so the BOP fits beneath the drill floor.",
    dur: 5,
    days: 21,
    cost: 1_400_000,
    view: "overview",
  },
  {
    id: "conductor",
    stage: "rigup",
    envs: ["onshore"],
    title: "Set the conductor",
    button: "Drive 20\" conductor",
    desc: "A large pipe is driven into the soft surface soil before the rig arrives. It keeps loose ground from caving and gives returning mud a path back to the tanks.",
    dur: 3,
    days: 2,
    cost: 300_000,
    view: "rig",
  },
  {
    id: "movein",
    stage: "rigup",
    envs: ["onshore"],
    title: "Move in the rig",
    button: "Move in rig loads",
    desc: "About forty truckloads bring the substructure, mast, drawworks, mud pumps, tanks, generators and camp. Each load is set in its place on the pad layout.",
    dur: 7,
    days: 4,
    rig: true,
    view: "overview",
  },
  {
    id: "mast",
    stage: "rigup",
    envs: ["onshore"],
    title: "Raise the mast",
    button: "Raise the mast",
    desc: "The mast is pinned to the substructure lying flat, then the drawworks pulls it upright with the drilling line. Everyone stands clear: it is one of the heaviest lifts of the job.",
    dur: 7,
    days: 1,
    rig: true,
    view: "rig",
  },
  {
    id: "bop",
    stage: "rigup",
    envs: ["onshore"],
    title: "Nipple up & test the BOP",
    button: "Install BOP",
    desc: "The blowout preventer bolts onto the wellhead in the cellar. Its rams and annular can seal the well in seconds. Every element is pressure tested before drilling starts.",
    dur: 4,
    days: 1.5,
    rig: true,
    view: "rig",
  },
  // Rig up: jack-up
  {
    id: "tow",
    stage: "rigup",
    envs: ["shallow", "deep"],
    title: { default: "Tow the rig to location", deep: "Tow the semi-sub to location" },
    button: "Start the tow",
    desc: {
      default: "Tugs tow the jack-up across the shelf with its legs raised high out of the water. Moves only start in a good weather window.",
      deep: "Tugs tow the semi-submersible at transit draft, its pontoons riding high. A deepwater rig is the size of a city block.",
    },
    dur: 8,
    days: (s) => (s.env === "deep" ? 8 : 4),
    rig: true,
    view: "overview",
  },
  {
    id: "legs",
    stage: "rigup",
    envs: ["shallow"],
    title: "Pin the legs & preload",
    button: "Lower the legs",
    desc: "The three legs are jacked down until the spudcans bite into the seabed. Seawater ballast then preloads the legs harder than any storm will, so they never punch through later.",
    dur: 6,
    days: 1.5,
    rig: true,
    view: "overview",
  },
  {
    id: "hull",
    stage: "rigup",
    envs: ["shallow"],
    title: "Jack the hull to air gap",
    button: "Jack up the hull",
    desc: "The hull climbs the legs out of the sea to a safe air gap, high enough that the biggest storm waves pass underneath.",
    dur: 5,
    days: 0.5,
    rig: true,
    view: "overview",
  },
  {
    id: "cantilever",
    stage: "rigup",
    envs: ["shallow"],
    title: "Skid the cantilever & set conductor",
    button: "Skid cantilever",
    desc: "The drilling package slides out on its cantilever over the well location, then a 30\" conductor is driven into the seabed to carry the wellhead.",
    dur: 5,
    days: 2,
    rig: true,
    view: "rig",
  },
  // Rig up: semi-sub
  {
    id: "moor",
    stage: "rigup",
    envs: ["deep"],
    title: "Run the mooring spread",
    button: "Run 8 anchors",
    desc: "Anchor-handling vessels lay eight anchors in a star pattern up to a mile from the rig. Tensioned chain and wire hold the semi within a few percent of water depth from the well.",
    dur: 8,
    days: 3,
    rig: true,
    view: "overview",
  },
  {
    id: "ballast",
    stage: "rigup",
    envs: ["deep"],
    title: "Ballast to drilling draft",
    button: "Ballast down",
    desc: "Seawater is pumped into the pontoons until the rig sinks to drilling draft. With its pontoons deep below the waves, the semi barely moves in a swell.",
    dur: 5,
    days: 0.5,
    rig: true,
    view: "overview",
  },
  {
    id: "riser",
    stage: "rigup",
    envs: ["deep"],
    title: "Run the riser & subsea BOP",
    button: "Run riser & BOP",
    desc: "The BOP stack, as tall as a three-storey house, is lowered on joints of marine riser and latched onto the wellhead on the seabed. The riser carries mud back up to the rig.",
    dur: 8,
    days: 4,
    rig: true,
    view: "subsea",
  },
  // Drilling (dynamic)
  ...SECTIONS.map<TaskDef>((sec, i) => ({
    id: `case-${i}`,
    stage: "drill",
    dynamic: true,
    title: `Run & cement ${sec.casing} casing`,
    button: `Run ${sec.casing} casing`,
    desc: `Pull out of hole, run ${sec.casing} casing to the section TD and pump cement up the annulus. Cement seals the rock behind the pipe so the next section can be drilled with heavier mud.`,
    dur: 9,
    days: sec.casingDays,
    cost: sec.casingCost,
    rig: true,
    view: "section",
  })),
  {
    id: "shutin",
    stage: "drill",
    dynamic: true,
    title: "Shut in the well",
    button: "Shut in!",
    desc: "Space out, stop the pumps and close the BOP. Shutting in quickly keeps the influx small. Read the shut-in drillpipe pressure to find the kill mud weight.",
    dur: 2,
    days: 0.05,
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "kill",
    stage: "drill",
    dynamic: true,
    title: "Kill the well",
    button: "Circulate kill mud",
    desc: "Wait & Weight: weight the mud up to kill mud weight, then circulate it down the string while the choke holds bottom-hole pressure constant. The influx is circulated out through the gas buster.",
    dur: 10,
    days: 1,
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "lcm",
    stage: "drill",
    dynamic: true,
    title: "Cure the losses",
    button: "Pump LCM pill",
    desc: "Pump a pill of lost-circulation material (sized fibres and flakes) to plug the fractures, then cut the ECD by lowering mud weight or flow rate.",
    dur: 5,
    days: 0.4,
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "trip",
    stage: "drill",
    dynamic: true,
    title: "Trip for a new bit",
    button: "Trip for new bit",
    desc: "Pull the whole string out, change the worn bit and run back in. Tripping costs hours, so you trip when a slow worn bit costs more than the trip.",
    dur: 7,
    days: (s) => tripDays(s),
    cost: 35_000,
    rig: true,
    view: "rig",
  },
  {
    id: "free",
    stage: "drill",
    dynamic: true,
    title: "Free the stuck pipe",
    button: "Work the pipe free",
    desc: "Jar, pump and work the string until it comes free, then circulate clean. Works well on a pack-off. Differentially stuck pipe is held by pressure, so jarring alone rarely frees it.",
    dur: 6,
    days: 1.2,
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "pill",
    stage: "drill",
    dynamic: true,
    title: "Spot a freeing pill",
    button: "Spot freeing pill & soak",
    desc: "Pump a light, oily spotting fluid around the stuck drill collars and let it soak. It breaks up the filter cake and lowers the pressure pushing the pipe against the sand, then the jars knock it loose.",
    dur: 7,
    days: 0.7,
    cost: 90_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "backoff",
    stage: "drill",
    dynamic: true,
    title: "Back off above the stuck point",
    button: "Back off the string",
    desc: "A free-point tool finds how deep the pipe still moves. A string shot (explosive cord) then shocks the first free connection while left-hand torque unscrews it. The string comes out; everything below stays behind as a fish.",
    dur: 6,
    days: 0.9,
    cost: 110_000,
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "washout",
    stage: "drill",
    dynamic: true,
    title: "Replace the washed-out joint",
    button: "Trip for the washout",
    desc: "Mud jetting through a crack in the pipe wall cuts it wider every minute. Pull out, find the washed-out joint, lay it down and inspect the rest of the string before running back in.",
    dur: 7,
    days: (s) => tripDays(s) + 0.2,
    cost: 45_000,
    rig: true,
    npt: true,
    view: "rig",
  },
  {
    id: "overshot",
    stage: "drill",
    dynamic: true,
    title: "Fish with overshot & jars",
    button: "Run overshot & jars",
    desc: "A fishing string is run with an overshot: a bowl that slips over the top of the fish and grips it with a spiral grapple. Latch on, jar upward and pull the fish out of the hole.",
    dur: 10,
    days: (s) => tripDays(s) * 1.4 + 0.5,
    cost: 160_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "washover",
    stage: "drill",
    dynamic: true,
    title: "Wash over the fish",
    button: "Run washover pipe",
    desc: "Large-bore washpipe with a rotary shoe is cut down over the fish, clearing packed cuttings from around it. It does not bring the fish out, but the next overshot run has a much better chance.",
    dur: 9,
    days: (s) => tripDays(s) + 0.8,
    cost: 140_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "dress",
    stage: "drill",
    dynamic: true,
    title: "Mill the top of the fish",
    button: "Mill the fish top",
    desc: "The broken end is jagged and bent, so the overshot cannot swallow it. A concave mill faced with crushed carbide grinds the top square. Watch for steel shavings on the ditch magnets.",
    dur: 8,
    days: (s) => tripDays(s) + 0.5,
    cost: 95_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "magnet",
    stage: "drill",
    dynamic: true,
    title: "Run a fishing magnet",
    button: "Run the magnet",
    desc: "The quickest junk run: a powerful magnet on the end of the string sweeps the bottom and picks up loose steel. Good for small pieces such as tong dies; heavy cones often fall off on the way out.",
    dur: 7,
    days: (s) => tripDays(s) + 0.1,
    cost: 35_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "basket",
    stage: "drill",
    dynamic: true,
    title: "Run a junk basket",
    button: "Run the junk basket",
    desc: "A reverse-circulating junk basket cuts a short core while the mud flow sweeps loose junk off bottom and into its catchers. Spring fingers hold the steel on the trip out.",
    dur: 8,
    days: (s) => tripDays(s) + 0.35,
    cost: 60_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "millup",
    stage: "drill",
    dynamic: true,
    title: "Mill up the junk",
    button: "Mill up the junk",
    desc: "When the junk will not come out, grind it up. A flat-bottomed junk mill dressed with crushed tungsten carbide turns steel into shavings that the mud and the ditch magnets carry away. Slow, but it nearly always works.",
    dur: 11,
    days: (s) => tripDays(s) + 1.1,
    cost: 120_000,
    rig: true,
    npt: true,
    view: "bit",
  },
  {
    id: "sidetrack",
    stage: "drill",
    dynamic: true,
    title: "Plug back & sidetrack",
    button: "Plug back & sidetrack",
    desc: "Leave the fish. A hard cement plug is set above it, then a bent-motor assembly kicks off the side of the plug and drills a new hole past the old one. You pay for the tools left behind and for re-drilling the footage.",
    dur: 11,
    days: (s) => tripDays(s) * 2 + 1.6,
    cost: (s) => 420_000 + fishValue(s),
    rig: true,
    npt: true,
    view: "section",
  },
  {
    id: "window",
    stage: "drill",
    dynamic: true,
    title: "Mill a casing window & sidetrack",
    button: "Mill a window & sidetrack",
    desc: "The fish is too close to the casing shoe to kick off in open hole. A whipstock (a long steel wedge) is anchored inside the casing and a string of mills is pushed off it, cutting a window through the steel into fresh rock.",
    dur: 13,
    days: (s) => tripDays(s) * 2 + 2.6,
    cost: (s) => 780_000 + fishValue(s),
    rig: true,
    npt: true,
    view: "section",
  },
  // Evaluate
  {
    id: "condition",
    stage: "evaluate",
    title: "Condition the hole",
    button: "Circulate bottoms up",
    desc: "Circulate until the cuttings are out and the mud is in good shape, so the logging tools run smoothly and read true formation values.",
    dur: 3,
    days: 0.5,
    rig: true,
    view: "section",
  },
  {
    id: "logs",
    stage: "evaluate",
    title: "Run wireline logs",
    button: "Run the logs",
    desc: "A string of tools on an electric cable measures natural gamma rays (shale vs sand), resistivity (water conducts, oil doesn't), density and neutron porosity. Together they reveal where the oil is and how much rock holds it.",
    dur: 11,
    days: 1.5,
    cost: 450_000,
    rig: true,
    view: "section",
  },
  {
    id: "petro",
    stage: "evaluate",
    title: "Interpret the logs",
    button: "Interpret the logs",
    desc: "Clean sand on the gamma ray + high resistivity = hydrocarbons. Density-neutron crossover flags gas at the top. Resistivity drops to water values at the oil-water contact.",
    dur: 3,
    days: 0.5,
    rig: true,
    view: "section",
  },
  {
    id: "test",
    stage: "evaluate",
    title: "Flow-test the reservoir",
    button: "Start the well test",
    desc: "A drill-stem test opens the reservoir to flow through the rig's test equipment. Oil is measured and gas is flared. The flow rate and pressure build-up prove the well can produce commercially.",
    dur: 12,
    days: 3,
    cost: 900_000,
    rig: true,
    view: "rig",
  },
  // Complete
  {
    id: "brine",
    stage: "complete",
    title: "Displace to completion brine",
    button: "Displace to brine",
    desc: "Mud is swapped for clean, solids-free brine heavy enough to hold the reservoir back, so no solids plug the perforations later.",
    dur: 3,
    days: 0.5,
    rig: true,
    view: "section",
  },
  {
    id: "tubing",
    stage: "complete",
    title: "Run tubing, packer & safety valve",
    button: "Run the completion",
    desc: "Production tubing is run with a packer that seals the annulus above the reservoir and a subsurface safety valve that closes automatically if the surface equipment is lost.",
    dur: 8,
    days: 3,
    cost: 1_200_000,
    rig: true,
    view: "section",
  },
  {
    id: "perforate",
    stage: "complete",
    title: "Perforate the oil zone",
    button: "Fire the guns",
    desc: "Shaped charges punch tunnels through casing and cement into the rock. Only the oil zone is shot: staying away from the gas cap above and the water below delays gas and water breakthrough.",
    dur: 5,
    days: 1,
    cost: 350_000,
    rig: true,
    view: "section",
  },
  {
    id: "tree",
    stage: "complete",
    title: { default: "Install the Christmas tree", shallow: "Install tree on the wellhead platform", deep: "Install the subsea tree" },
    button: "Install the tree",
    desc: {
      default: "The Christmas tree replaces the BOP: a stack of valves that controls flow from the well for the rest of its life.",
      shallow: "A small unmanned wellhead platform is installed over the well and the Christmas tree is mounted on its deck.",
      deep: "An ROV guides the subsea tree onto the wellhead on the seabed. Control umbilicals let the FPSO open and close its valves remotely.",
    },
    dur: 6,
    days: 1.5,
    cost: (s) => (s.env === "deep" ? 22_000_000 : s.env === "shallow" ? (s.wells.length ? 3_000_000 : 35_000_000) : 450_000),
    rig: true,
    view: "rig",
  },
  {
    id: "rigdown",
    stage: "complete",
    title: { default: "Rig down & move off", shallow: "Jack down & tow off", deep: "Pull anchors & move off" },
    button: "Release the rig",
    desc: "The rig is released to its next location. No more wells can be drilled on this pad afterwards: from here the field is run by the production team.",
    dur: 8,
    days: (s) => (s.env === "onshore" ? 3 : 2),
    rig: true,
    view: "overview",
  },
  {
    id: "skid",
    stage: "complete",
    dynamic: true,
    title: { default: "Walk the rig to the next slot", shallow: "Skid the drill floor to the next slot", deep: "Move the rig over the next slot" },
    button: "Skid to the next slot",
    desc: {
      default:
        "Hydraulic feet lift the whole rig, mast up and pipe in the derrick, and walk it a few metres along the cellar to the next wellhead. Hours instead of the days a full rig move takes: that is why wells are drilled from pads.",
      shallow: "The drill floor skids across the cantilever to line up with the next conductor. The hull and legs stay where they are.",
      deep: "The riser is lifted clear of the wellhead and the rig is winched across on its anchor lines to the next slot on the subsea template.",
    },
    dur: 8,
    days: (s) => (s.env === "onshore" ? 0.6 : s.env === "shallow" ? 0.8 : 3),
    cost: (s) => (s.env === "onshore" ? 120_000 : s.env === "shallow" ? 350_000 : 1_500_000),
    rig: true,
    view: "rig",
  },
  // Produce
  {
    id: "commission",
    stage: "produce",
    title: { default: "Build & commission the EPF", shallow: "Hook up to the FPSO", deep: "Tie back to the FPSO" },
    button: { default: "Commission the EPF", shallow: "Hook up the FPSO", deep: "Start the tie-back" },
    desc: {
      default:
        "The Early Production Facility is a skid-mounted plant: inlet manifold, three-phase separator, heater treater, storage tanks and a flare. It lets the field earn money years before a permanent plant is built.",
      shallow:
        "A flowline on the seabed links the wellhead platform to a Floating Production, Storage and Offloading vessel. The FPSO separates oil, gas and water and stores the crude in its hull.",
      deep: "A flowline and riser connect the subsea tree to the FPSO, with an umbilical carrying power, hydraulics and chemicals. The FPSO separates oil, gas and water and stores crude in its hull.",
    },
    dur: 9,
    days: (s) => (s.env === "onshore" ? 90 : 180),
    cost: (s) => facilityOf(s).capex,
    view: "facility",
  },
  {
    id: "esp",
    stage: "produce",
    dynamic: true,
    title: "Install an electric submersible pump",
    button: "Workover: install ESP",
    desc: "As reservoir pressure falls and water cut rises, the fluid column gets too heavy for the well to flow on its own. An ESP at the bottom of the tubing lifts it to surface.",
    dur: 6,
    days: 8,
    cost: (s) => ENVS[s.env].espCost * Math.max(1, padOf(s).producers),
    view: "section",
  },
];

export const TASK = Object.fromEntries(TASKS.map((t) => [t.id, t])) as Record<string, TaskDef>;

export function stageTasks(stage: StageId, env: Env) {
  return TASKS.filter((t) => t.stage === stage && !t.dynamic && (!t.envs || t.envs.includes(env)));
}

/** The checklist for a phase. Development wells skip the flow test: the discovery well already proved the reservoir. */
export function tasksFor(s: FieldState, stage: StageId = s.stage) {
  return stageTasks(stage, s.env).filter((t) => !(t.id === "test" && s.wells.length > 0));
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export type DrillStatus = "off-bottom" | "drilling" | "shut-in" | "stuck" | "fish" | "section-td" | "done";

/** Something left in the hole that has to come out before drilling can go on. */
export type Fish = {
  kind: "string" | "junk";
  /** What it is, for messages. */
  name: string;
  /** MD of the top and bottom. */
  top: number;
  base: number;
  attempts: number;
  washed: boolean;
  dressed: boolean;
  /** Light pieces such as tong dies, which a magnet can lift. */
  small: boolean;
  /** Days spent fishing so far. */
  days: number;
};

/** A hole that was plugged and left behind by a sidetrack. */
export type LostHole = {
  /** Kick-off point and bottom, ft MD. */
  ko: number;
  to: number;
  /** Number of sidetracks this hole already had (it follows that path). */
  n: number;
  fish: { top: number; base: number } | null;
  window: boolean;
};

/** Drilling record of a finished well on the pad. */
export type WellRecord = {
  name: string;
  plan: PlanId;
  depth: number;
  sidetracks: number[];
  lost: LostHole[];
  cost: number;
  days: number;
  kicks: number;
  incidents: number;
  bits: number;
  fished: number;
};

export type DrillState = {
  /** Directional plan being drilled (fixes the slot too). */
  plan: PlanId;
  /** Measured depth of the hole, ft below the mudline. */
  depth: number;
  status: DrillStatus;
  section: number;
  casingSet: number;
  wob: number;
  rpm: number;
  flow: number;
  mwTarget: number;
  mw: number;
  rop: number;
  ecd: number;
  spp: number;
  torque: number;
  hookload: number;
  bitWear: number;
  cuttings: number;
  pit: number;
  influx: number;
  kick: boolean;
  losing: boolean;
  lossRate: number;
  sidpp: number;
  sicp: number;
  lcmBonus: number;
  kicks: number;
  incidents: number;
  bits: number;
  flags: Record<string, boolean>;
  avgRop: number;
  /** Background gas in the returns, units (mud-logger total gas). */
  gas: number;
  /** Pit gain (+) or loss (−) rate, bbl/h. */
  gainRate: number;
  /** Flow-out paddle, % of flow in. */
  flowOut: number;
  /** Corrected d-exponent. */
  dxc: number;
  /** Mechanical specific energy, ksi. */
  mse: number;
  /** Mud log samples every LOG_STEP ft. */
  trace: TraceSample[];
  /** Kill sheet, computed when the well is shut in. */
  kill: KillSheet | null;
  /** Fatigue of the drill string, 0 fresh. Grows with RPM, torque and bends in the hole. */
  fatigue: number;
  /** Washout in the string: 0 none, 1 about to part. */
  washout: number;
  fish: Fish | null;
  stuckBy: "pack" | "diff" | "";
  /** Attempts to free the stuck pipe. */
  tries: number;
  /** Hours the string has been still across permeable rock. */
  still: number;
  /** Extra pore pressure in a pressured lens, ppg above normal. */
  lens: number;
  sidetracks: number[];
  lost: LostHole[];
  /** Fish recovered. */
  fished: number;
};

export type TraceSample = { d: number; rop: number; dxc: number; gas: number; mw: number };

export type KillSheet = {
  tvd: number;
  sidpp: number;
  sicp: number;
  pitGain: number;
  omw: number;
  kmw: number;
  /** Slow circulating rate pressure, psi. */
  scr: number;
  icp: number;
  fcp: number;
  /** Strokes surface to bit. */
  strokes: number;
  /** Influx gradient from the shut-in pressures, psi/ft. */
  influxGrad: number;
  influxType: string;
  /** Maximum allowable annular surface pressure at the shoe, psi. */
  maasp: number;
};

export type ProdSample = { d: number; o: number; w: number; p: number };

export type ProdState = {
  online: boolean;
  day: number;
  choke: number;
  esp: boolean;
  espInstalled: boolean;
  pr: number;
  pi: number;
  pwf: number;
  oil: number;
  gas: number;
  water: number;
  wc: number;
  gor: number;
  cumOil: number;
  cumGas: number;
  cumWater: number;
  tank: number;
  offload: number;
  offloads: number;
  constrained: boolean;
  dead: boolean;
  history: ProdSample[];
  cash: number;
  capex: number;
  paybackDay: number | null;
  peak: number;
  ended: boolean;
  price: number;
  flags: Record<string, boolean>;
  /** Water injected for pressure support, bbl/d. */
  winj: number;
  /** Tubing head pressure, psi. */
  thp: number;
  /** Gas burnt as fuel and flared, MMscf/d. */
  fuel: number;
  flared: number;
  /** Cumulative CO2 from fuel and flare, tonnes. */
  co2: number;
  revenueDay: number;
  opexDay: number;
  cumOpex: number;
};

export type EventTag = "discovery" | "first-oil" | "payback" | "td" | "million" | "stage" | "spud" | "kick" | "incident" | "offload" | "dead" | "end" | "weather" | "washout" | "twistoff" | "junk" | "stuck" | "fished" | "miss" | "free" | "skid" | "sidetrack";
export type FieldEvent = { id: number; at: string; kind: "info" | "good" | "warn" | "alarm"; text: string; t?: number; tag?: EventTag };

export type FieldState = {
  env: Env;
  started: boolean;
  stage: StageId;
  done: Record<string, true>;
  /** Running operation. `ok` is the outcome of a fishing attempt, decided when it starts. */
  task: { id: string; t: number; dur: number; ok?: boolean } | null;
  day: number;
  cost: number;
  npt: number;
  speed: 1 | 4 | 16;
  paused: boolean;
  /** Simulated weather. `left` is real seconds until it clears; `wow` is days lost waiting on weather this spell. */
  weather: { kind: Weather; left: number; wow: number };
  drill: DrillState;
  /** Wells already finished on this pad. The one in `drill` joins them when the rig skids. */
  wells: WellRecord[];
  /** Plan chosen for the next slot while the rig skids. */
  nextPlan: PlanId | "";
  /** Cost and day counters when the current well was started. */
  wellStart: { cost: number; day: number };
  /** The current problem came from the situation trainer: it does not count against the score. */
  training: boolean;
  prod: ProdState;
  events: FieldEvent[];
  /** Wall-clock seconds the sim has run, for animation. */
  clock: number;
  /** Suggested camera, bumped when the story moves somewhere new. */
  view: { id: ViewId; n: number };
};

const DRILL_HOURS_PER_SEC = 0.3;
export const LOG_STEP = 30;
const PROD_DAYS_PER_SEC = 2.5;
export const PIT_BASE = 600;

export function initialDrill(plan: PlanId = "vertical"): DrillState {
  return {
    plan,
    depth: 0,
    status: "off-bottom",
    section: 0,
    casingSet: 0,
    wob: 25,
    rpm: 110,
    flow: 900,
    mwTarget: 8.8,
    mw: 8.8,
    rop: 0,
    ecd: 8.8,
    spp: 0,
    torque: 0,
    hookload: 0,
    bitWear: 0,
    cuttings: 0,
    pit: PIT_BASE,
    influx: 0,
    kick: false,
    losing: false,
    lossRate: 0,
    sidpp: 0,
    sicp: 0,
    lcmBonus: 0,
    kicks: 0,
    incidents: 0,
    bits: 1,
    flags: {},
    avgRop: 0,
    gas: 0,
    gainRate: 0,
    flowOut: 0,
    dxc: 0,
    mse: 0,
    trace: [],
    kill: null,
    fatigue: 0,
    washout: 0,
    fish: null,
    stuckBy: "",
    tries: 0,
    still: 0,
    lens: 0,
    sidetracks: [],
    lost: [],
    fished: 0,
  };
}

export function reservoirPressure(env: Env) {
  return ppAt(RESERVOIR.perfTop) * 0.052 * (RESERVOIR.perfTop + ENVS[env].waterDepthFt);
}

function initialProd(env: Env): ProdState {
  const pr = reservoirPressure(env);
  return {
    online: false,
    day: 0,
    choke: 50,
    esp: false,
    espInstalled: false,
    pr,
    pi: ENVS[env].pi,
    pwf: pr,
    oil: 0,
    gas: 0,
    water: 0,
    wc: 0,
    gor: 650,
    cumOil: 0,
    cumGas: 0,
    cumWater: 0,
    tank: 0,
    offload: 0,
    offloads: 0,
    constrained: false,
    dead: false,
    history: [],
    cash: 0,
    capex: 0,
    paybackDay: null,
    peak: 0,
    ended: false,
    price: 75,
    flags: {},
    winj: 0,
    thp: 0,
    fuel: 0,
    flared: 0,
    co2: 0,
    revenueDay: 0,
    opexDay: 0,
    cumOpex: 0,
  };
}

export function initialState(env: Env): FieldState {
  return {
    env,
    started: false,
    stage: "survey",
    done: {},
    task: null,
    day: 0,
    cost: 0,
    npt: 0,
    speed: 1,
    paused: false,
    weather: { kind: "clear", left: 0, wow: 0 },
    drill: initialDrill(),
    wells: [],
    nextPlan: "",
    wellStart: { cost: 0, day: 0 },
    training: false,
    prod: initialProd(env),
    events: [],
    clock: 0,
    view: { id: "survey", n: 0 },
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** 0..1 progress of a task: 1 when done, partial while running. */
export function progressOf(s: FieldState, id: string) {
  if (s.task?.id === id) return Math.min(1, s.task.t / s.task.dur);
  return s.done[id] ? 1 : 0;
}

export const stageIndex = (id: StageId) => STAGES.findIndex((x) => x.id === id);

export function mdOf(s: FieldState, depth = s.drill.depth) {
  return depth + ENVS[s.env].rkbFt;
}

/** Where the hole is at a measured depth: TVD, inclination, position on the section and which rock. */
export function posAt(d: Pick<DrillState, "plan" | "sidetracks">, md: number): HolePoint {
  return holeAt(d.plan, d.sidetracks, md);
}
export const tvdAt = (d: DrillState, md = d.depth) => posAt(d, md).tvd;
/** Crest-equivalent depth, used to look up the rock and its pressures. */
export const geoAt = (d: DrillState, md = d.depth) => posAt(d, md).geo;
/** Pore pressure at the bit, including a pressured lens. */
export const porePressure = (d: DrillState) => ppAt(geoAt(d)) + d.lens;

/** Measured depth where a section ends, following the well plan. */
export function sectionEnd(d: Pick<DrillState, "plan">, i: number) {
  return PLANS[d.plan].shoes[Math.min(i, 2)];
}
export function wellTD(d: Pick<DrillState, "plan">) {
  return PLANS[d.plan].shoes[2];
}

/** Flow needed to keep the hole clean. Cuttings slide down the low side worst between 30° and 60°. */
export function minFlowOf(d: DrillState) {
  const inc = posAt(d, d.depth).inc;
  const k = inc < 15 ? 1 : inc < 30 ? 1.06 : inc <= 65 ? 1.16 : 1.1;
  return Math.round((SECTIONS[d.section].minFlow * k) / 10) * 10;
}

/** Days for one round trip at the current depth. */
function tripDays(s: FieldState) {
  return 0.15 + (s.drill.depth / 1000) * 0.06;
}

export function shoeDepth(d: DrillState) {
  return d.casingSet > 0 ? sectionEnd(d, d.casingSet - 1) : 0;
}

/** Weakest exposed formation strength: the last casing shoe (or the conductor). */
export function weakPoint(d: DrillState) {
  return (d.casingSet > 0 ? fgAt(geoAt(d, shoeDepth(d))) : 11.2) + d.lcmBonus;
}

export function stageComplete(s: FieldState, stage: StageId = s.stage) {
  if (stage === "drill") return Boolean(s.done[`case-${SECTIONS.length - 1}`]);
  if (stage === "produce") return s.prod.ended;
  return tasksFor(s, stage).every((t) => s.done[t.id]);
}

let eventId = 0;
function fmtAt(s: FieldState) {
  if (s.stage === "produce" && s.prod.online) return `Prod day ${Math.floor(s.prod.day)}`;
  return `Day ${Math.floor(s.day)}`;
}

/** After loading a saved campaign, continue event ids above the stored ones. */
export function restoreEventIds(events: FieldEvent[]) {
  for (const e of events) if (e.id > eventId) eventId = e.id;
}

export function pushEvent(s: FieldState, kind: FieldEvent["kind"], text: string, tag?: EventTag) {
  s.events.unshift({ id: ++eventId, at: fmtAt(s), kind, text, t: s.clock, ...(tag ? { tag } : {}) });
  if (s.events.length > 40) s.events.length = 40;
}

function setView(s: FieldState, id: ViewId | undefined) {
  if (!id) return;
  s.view = { id, n: s.view.n + 1 };
}

/** Annular capacity around the BHA, bbl/ft. */
export function annCap(hole: number, od = 6.5) {
  return (hole * hole - od * od) / 1029.4;
}
/** Drill-pipe capacity (5" 19.5 lb/ft), bbl/ft. */
export const DP_CAP = 0.01776;
/** Triplex pump output at 95% efficiency, gal/stroke (two 6" × 12" pumps share the flow). */
export const PUMP_GPS = 4.2;

/** Influx fluid from the formation that kicked: water from the aquifer, gas from the reservoir crest. */
export function influxFluid(d: DrillState): { grad: number; name: string } {
  const { geo, tvd: depth } = posAt(d, d.depth);
  const f = formationAt(geo);
  if (d.lens > 0 && f.id !== "reservoir") return { grad: 0.15, name: "gas" };
  if (f.id === "aquifer") return { grad: 0.45, name: "salt water" };
  if (f.id === "reservoir" && depth < RESERVOIR.goc) return { grad: 0.11, name: "gas" };
  if (f.id === "reservoir" && depth < RESERVOIR.owc) return { grad: 0.3, name: "oil with gas" };
  return { grad: 0.45, name: "formation water" };
}

/** Stand-pipe pressure for a flow rate, psi. */
export function sppAt(s: FieldState, flow: number, mw = s.drill.mw) {
  const d = s.drill;
  const sec = SECTIONS[d.section];
  if (flow <= 0) return 0;
  return Math.pow(flow / 1000, 1.85) * 3200 * Math.pow(mw / 10, 0.8) * (0.6 + (0.4 * d.depth) / 9000) * Math.pow(12.25 / sec.hole, 0.8) * (1 - 0.3 * d.washout) * (d.status === "fish" && d.fish?.kind === "string" ? 0.55 : 1);
}

/** Stabilised shut-in drill-pipe and casing pressures for the current influx. */
export function shutInPressures(s: FieldState) {
  const d = s.drill;
  const env = ENVS[s.env];
  const tvd = tvdAt(d) + env.waterDepthFt;
  d.sidpp = Math.max(0, (porePressure(d) - d.mw) * 0.052 * tvd);
  const h = d.influx / annCap(SECTIONS[d.section].hole);
  d.sicp = d.sidpp + Math.max(0, h) * (d.mw * 0.052 - influxFluid(d).grad);
}

/** Wait & Weight kill sheet from the shut-in readings. */
export function killSheet(s: FieldState): KillSheet {
  const d = s.drill;
  const env = ENVS[s.env];
  const sec = SECTIONS[d.section];
  const tvd = tvdAt(d) + env.waterDepthFt;
  const kmw = Math.ceil((d.mw + d.sidpp / (0.052 * tvd) + 0.05) * 10) / 10;
  const scrFlow = sec.flowRange[0] / 2;
  const scr = sppAt(s, scrFlow);
  const h = Math.max(1, d.influx / annCap(sec.hole));
  const influxGrad = d.mw * 0.052 - (d.sicp - d.sidpp) / h;
  const influxType = influxGrad < 0.25 ? "gas" : influxGrad < 0.38 ? "oil / gas mix" : "water";
  const shoe = tvdAt(d, shoeDepth(d)) || 120;
  return {
    tvd,
    sidpp: d.sidpp,
    sicp: d.sicp,
    pitGain: d.influx,
    omw: d.mw,
    kmw,
    scr,
    icp: scr + d.sidpp,
    fcp: (scr * kmw) / d.mw,
    strokes: Math.round(((d.depth + env.rkbFt) * DP_CAP * 42) / PUMP_GPS),
    influxGrad,
    influxType,
    maasp: Math.max(0, (weakPoint(d) - d.mw) * 0.052 * (shoe + env.waterDepthFt)),
  };
}

/* ------------------------------------------------------------------ */
/* Pad: several wells from one cellar                                  */
/* ------------------------------------------------------------------ */

export const wellName = (i: number) => `DS-${i + 1}`;

function recordOf(s: FieldState): WellRecord {
  const d = s.drill;
  return {
    name: wellName(s.wells.length),
    plan: d.plan,
    depth: d.depth,
    sidetracks: d.sidetracks,
    lost: d.lost,
    cost: s.cost - s.wellStart.cost,
    days: s.day - s.wellStart.day,
    kicks: d.kicks,
    incidents: d.incidents,
    bits: d.bits,
    fished: d.fished,
  };
}

/** Every completed well on the pad, including the current one once its tree is on. */
export function padWells(s: FieldState): WellRecord[] {
  return s.done.tree ? [...s.wells, recordOf(s)] : s.wells;
}

/** Plans whose slot is still empty. */
export function openPlans(s: FieldState): WellPlan[] {
  const used = new Set([...s.wells.map((w) => w.plan), s.drill.plan]);
  return PLAN_LIST.filter((p) => !used.has(p.id));
}

/** What the completed wells add up to. */
export function padOf(s: FieldState) {
  const wells = padWells(s).map((w) => PLANS[w.plan]);
  const prod = wells.filter((w) => w.role === "producer");
  const list = prod.length ? prod : [PLANS.vertical];
  return {
    producers: list.length,
    injectors: wells.length - prod.length,
    pi: list.reduce((a, w) => a + w.pi, 0),
    /** Oil in place drained, stb. */
    stoiip: ENVS[s.env].stoiip * wells.reduce((a, w) => a + w.volume, prod.length ? 0 : 1),
  };
}

/** Facility sized for the number of wells tied in. */
export function facilityOf(s: FieldState) {
  const env = ENVS[s.env];
  const pad = padOf(s);
  const k = 1 + 0.55 * (pad.producers - 1);
  return {
    oilCap: env.oilCap * k,
    liquidCap: env.liquidCap * k,
    storage: env.storageBbl,
    capex: env.facilityCapex * (1 + 0.28 * (pad.producers - 1) + 0.12 * pad.injectors),
  };
}

/** Drilling totals over the whole pad. */
export function drillTotals(s: FieldState) {
  const d = s.drill;
  const sum = (k: "kicks" | "incidents" | "bits" | "fished") => s.wells.reduce((a, w) => a + w[k], d[k]);
  return {
    wells: s.wells.length + (s.stage === "survey" || s.stage === "plan" || s.stage === "rigup" ? 0 : 1),
    kicks: sum("kicks"),
    incidents: sum("incidents"),
    bits: sum("bits"),
    fished: sum("fished"),
    sidetracks: s.wells.reduce((a, w) => a + w.sidetracks.length, d.sidetracks.length),
    footage: s.wells.reduce((a, w) => a + w.depth, d.depth),
  };
}

/* ------------------------------------------------------------------ */
/* Fishing                                                             */
/* ------------------------------------------------------------------ */

/** Replacement value of what is in the hole. */
function fishValue(s: FieldState) {
  const f = s.drill.fish;
  if (!f || f.kind === "junk") return 0;
  return (s.env === "onshore" ? 650_000 : 1_600_000) + (f.base - f.top) * 90;
}

/** Fishing crew and tool rental, $/day on top of the rig. */
const FISHING_CREW = 22_000;

/** Chance that an operation solves the problem, 0..1. */
export function chanceOf(s: FieldState, id: string): number {
  const d = s.drill;
  const f = d.fish;
  const clamp = (v: number) => Math.min(0.97, Math.max(0.1, v));
  const deep = posAt(d, d.depth).inc > 45 ? 0.07 : 0;
  switch (id) {
    case "free":
      return clamp(d.stuckBy === "diff" ? 0.3 - d.tries * 0.05 : 0.78 + d.tries * 0.1);
    case "pill":
      return clamp(0.76 - d.tries * 0.08);
    case "overshot":
      return f ? clamp(0.58 - f.attempts * 0.1 + (f.washed ? 0.22 : 0) + (f.dressed ? 0.16 : 0) - deep) : 0;
    case "magnet":
      return f ? (f.small ? 0.82 : 0.38) : 0;
    case "basket":
      return f ? clamp((f.small ? 0.78 : 0.68) - deep) : 0;
    case "millup":
      return 0.94;
    default:
      return 1;
  }
}

/** Kick-off point for a sidetrack around the current fish, and whether it has to go through casing. */
export function kickoff(s: FieldState) {
  const d = s.drill;
  const shoe = shoeDepth(d) || 250;
  const top = d.fish ? d.fish.top : d.depth;
  const open = top - shoe >= 260;
  const ko = open ? Math.max(shoe + 90, top - 160) : Math.max(120, Math.min(shoe, top) - 170);
  return { ko: Math.round(ko), window: !open && d.casingSet > 0 };
}

/** Fishing economics: the longest it pays to keep fishing before plugging back. */
export function fishLimit(s: FieldState) {
  const d = s.drill;
  if (!d.fish || d.fish.kind === "junk") return null;
  const { ko, window } = kickoff(s);
  const rate = ENVS[s.env].dayRate + FISHING_CREW;
  const redrill = (d.depth - ko) / Math.max(40, d.avgRop || 60) / 24 + 0.2;
  const sidetrack = taskCost(s, TASK[window ? "window" : "sidetrack"]) + redrill * ENVS[s.env].dayRate;
  const p = chanceOf(s, "overshot");
  return { days: (p * sidetrack) / rate, spent: d.fish.days, sidetrack, redrill, rate, p };
}

/** Ways out of the current problem. */
export function remedies(s: FieldState) {
  const ids = ["free", "pill", "backoff", "overshot", "washover", "dress", "magnet", "basket", "millup", "sidetrack", "window"];
  return ids
    .filter((id) => canStart(s, id).ok)
    .map((id) => ({ id, task: TASK[id], chance: CHANCY.has(id) ? chanceOf(s, id) : null, days: taskDays(s, TASK[id]), cost: taskCost(s, TASK[id]) }));
}

function loseString(s: FieldState, name: string, text: string, at?: number) {
  const d = s.drill;
  const shoe = shoeDepth(d) || 120;
  const len = at ? d.depth - at : 280 + Math.random() * 720;
  const top = Math.round(Math.max(Math.min(shoe + 40, d.depth - 120), d.depth - len));
  d.fish = { kind: "string", name, top, base: d.depth, attempts: 0, washed: false, dressed: false, small: false, days: 0 };
  d.status = "fish";
  d.washout = 0;
  d.flags.wash = false;
  d.fatigue = 0.1;
  d.stuckBy = "";
  d.tries = 0;
  d.rop = 0;
  s.speed = 1;
  pushEvent(s, "alarm", text.replace("{top}", Math.round(mdOf(s, top)).toLocaleString("en-US")), "twistoff");
  setView(s, "bit");
}

function dropJunk(s: FieldState, small: boolean, text: string) {
  const d = s.drill;
  d.fish = { kind: "junk", name: small ? "a tong die" : "two bit cones", top: d.depth - 3, base: d.depth, attempts: 0, washed: false, dressed: false, small, days: 0 };
  d.status = "fish";
  d.rop = 0;
  s.speed = 1;
  pushEvent(s, "alarm", text, "junk");
  setView(s, "bit");
}

function stick(s: FieldState, by: "pack" | "diff", text: string) {
  const d = s.drill;
  d.status = "stuck";
  d.stuckBy = by;
  d.tries = 0;
  d.still = 0;
  d.rop = 0;
  s.speed = 1;
  pushEvent(s, "alarm", text, "stuck");
}

/* ------------------------------------------------------------------ */
/* Situation trainer                                                   */
/* ------------------------------------------------------------------ */

export type Situation = "kick" | "losses" | "packoff" | "diff" | "washout" | "twistoff" | "junk";

export const SITUATIONS: { id: Situation; name: string; teaches: string }[] = [
  { id: "kick", name: "Take a kick", teaches: "Spot the pit gain, shut in, read the pressures and kill the well." },
  { id: "losses", name: "Lost circulation", teaches: "Mud disappears into fractures: cut the ECD or pump LCM." },
  { id: "packoff", name: "Pack-off", teaches: "The hole closes around the string in a cuttings bed." },
  { id: "diff", name: "Differential sticking", teaches: "Pressure holds the pipe against a permeable sand." },
  { id: "washout", name: "Washout in the string", teaches: "SPP falls at constant strokes: find it before the pipe parts." },
  { id: "twistoff", name: "Twist-off & fishing", teaches: "The string parts. Fish it with an overshot, or plug back and sidetrack." },
  { id: "junk", name: "Junk in the hole", teaches: "Bit cones on bottom: magnet, junk basket or mill." },
];

export function canInject(s: FieldState): Availability {
  const d = s.drill;
  if (s.stage !== "drill" || d.status === "done") return { ok: false, reason: "Situations can be set while drilling." };
  if (s.task) return { ok: false, reason: "Wait for the current operation to finish." };
  if (d.depth < 800) return { ok: false, reason: "Drill past 800 ft first." };
  if ((d.status !== "drilling" && d.status !== "off-bottom") || d.kick || d.losing || d.washout > 0 || d.lens > 0) return { ok: false, reason: "Deal with the current problem first." };
  return { ok: true };
}

/** Instructor control: throw a problem at the crew. It does not count against the score. */
export function inject(s: FieldState, id: Situation) {
  if (!canInject(s).ok) return false;
  const d = s.drill;
  s.training = true;
  s.speed = 1;
  const at = Math.round(mdOf(s)).toLocaleString("en-US");
  switch (id) {
    case "kick":
      d.lens = Math.max(0.1, Math.max(d.mw, d.ecd) + 0.5 - ppAt(geoAt(d)));
      pushEvent(s, "warn", "Trainer: the bit has drilled into a pressured gas lens. Watch the pits and the flow-out.");
      break;
    case "losses":
      if (d.flow < 300) d.flow = SECTIONS[d.section].flowRange[0];
      d.lcmBonus += d.ecd - 0.4 - weakPoint(d);
      pushEvent(s, "warn", "Trainer: natural fractures opened up in the hole. Watch the returns.");
      break;
    case "packoff":
      d.cuttings = 1;
      stick(s, "pack", `Trainer: the hole packed off around the string at ${at} ft. Pumps pressured up, no rotation.`);
      break;
    case "diff":
      stick(s, "diff", `Trainer: differentially stuck at ${at} ft after a connection. Full returns, but no movement up, down or around.`);
      break;
    case "washout":
      d.washout = 0.12;
      d.flags.wash = false;
      pushEvent(s, "info", "Trainer: a crack has opened in the drill string. Watch the stand-pipe pressure.");
      break;
    case "twistoff":
      loseString(s, "drill collars and BHA", "Trainer: twist-off! Hookload and torque dropped. Top of fish at {top} ft MD.");
      break;
    case "junk":
      dropJunk(s, false, "Trainer: two roller cones came off the bit. Erratic torque and no progress: junk in the hole.");
      break;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

/** Operations that can be run any number of times. */
const REPEAT = new Set(["trip", "lcm", "free", "shutin", "kill", "pill", "backoff", "washout", "overshot", "washover", "dress", "magnet", "basket", "millup", "sidetrack", "window", "skid"]);
/** Operations whose outcome is a matter of chance. */
const CHANCY = new Set(["free", "pill", "overshot", "magnet", "basket", "millup"]);

export type Availability = { ok: boolean; reason?: string };

export function canStart(s: FieldState, id: string): Availability {
  const t = TASK[id];
  if (!t) return { ok: false };
  if (s.task) return { ok: false, reason: "Another operation is in progress." };
  if (s.done[id] && !REPEAT.has(id)) return { ok: false, reason: "Done." };
  if (t.stage !== s.stage) return { ok: false, reason: "Not in this phase." };
  const d = s.drill;
  if (!t.dynamic) {
    const list = tasksFor(s);
    const i = list.findIndex((x) => x.id === id);
    if (list.slice(0, i).some((x) => !s.done[x.id])) return { ok: false, reason: "Finish the earlier steps first." };
    return { ok: true };
  }
  switch (id) {
    case "shutin":
      return d.kick && d.status !== "shut-in" ? { ok: true } : { ok: false };
    case "kill":
      return d.status === "shut-in" ? { ok: true } : { ok: false };
    case "lcm":
      return d.losing && d.status !== "shut-in" ? { ok: true } : { ok: false };
    case "trip":
      return d.bitWear > 0.45 && (d.status === "drilling" || d.status === "off-bottom") && !d.kick ? { ok: true } : { ok: false };
    case "free":
      return { ok: d.status === "stuck" };
    case "pill":
      return { ok: d.status === "stuck" && d.stuckBy === "diff" };
    case "backoff":
      return { ok: d.status === "stuck" && d.tries > 0 };
    case "washout":
      return { ok: d.washout > 0 && Boolean(d.flags.wash) && (d.status === "drilling" || d.status === "off-bottom") && !d.kick };
    case "overshot":
      return { ok: d.status === "fish" && d.fish?.kind === "string" };
    case "washover":
      return { ok: d.status === "fish" && d.fish?.kind === "string" && !d.fish.washed };
    case "dress":
      return { ok: d.status === "fish" && d.fish?.kind === "string" && !d.fish.dressed };
    case "magnet":
    case "basket":
    case "millup":
      return { ok: d.status === "fish" && d.fish?.kind === "junk" };
    case "sidetrack":
    case "window":
      return { ok: d.status === "fish" && d.fish?.kind === "string" && kickoff(s).window === (id === "window") };
    case "skid":
      return { ok: Boolean(s.done.tree) && !s.done.rigdown && openPlans(s).length > 0 };
    case "esp":
      return s.prod.online && !s.prod.espInstalled && !s.prod.ended ? { ok: true } : { ok: false };
    default:
      if (id.startsWith("case-")) {
        return d.status === "section-td" && Number(id.slice(5)) === d.section && !d.kick ? { ok: true } : { ok: false };
      }
      return { ok: false };
  }
}

export function startTask(s: FieldState, id: string) {
  if (!canStart(s, id).ok) return false;
  const t = TASK[id];
  s.task = { id, t: 0, dur: t.dur };
  if (CHANCY.has(id)) s.task.ok = Math.random() < chanceOf(s, id);
  if (t.view) setView(s, t.view);
  if (id === "esp") s.prod.online = false;
  return true;
}

/** Move the rig to another slot and start the chosen well. */
export function skidTo(s: FieldState, plan: PlanId) {
  if (!openPlans(s).some((p) => p.id === plan) || !canStart(s, "skid").ok) return false;
  s.nextPlan = plan;
  return startTask(s, "skid");
}

/** Rig days an operation takes. */
export function taskDays(s: FieldState, t: TaskDef) {
  return typeof t.days === "function" ? t.days(s) : t.days;
}
/** Cost of an operation including the day rate, $. */
export function taskCost(s: FieldState, t: TaskDef) {
  const fixed = typeof t.cost === "function" ? t.cost(s) : (t.cost ?? 0);
  return fixed + (t.rig ? taskDays(s, t) * ENVS[s.env].dayRate : 0);
}

function finishTask(s: FieldState) {
  const run = s.task!;
  const t = TASK[run.id];
  const days = taskDays(s, t);
  const cost = taskCost(s, t);
  s.task = null;
  s.done[t.id] = true;
  s.day += days;
  s.cost += cost;
  if (t.npt && !s.training) s.npt += days;
  const d = s.drill;
  const ok = run.ok !== false;
  if (d.fish) {
    d.fish.days += days;
    s.cost += days * FISHING_CREW;
  }
  const env = ENVS[s.env];

  switch (t.id) {
    case "acquire":
      pushEvent(s, "good", "Acquisition complete: 1.2 million traces recorded.");
      break;
    case "process":
      pushEvent(s, "good", "Processing done. A domed structure appears below 8,000 ft.");
      break;
    case "interpret":
      pushEvent(s, "good", `Four-way dip closure mapped. Prospect volume: ${fmtMM(env.stoiip)} stb oil in place in the well's drainage area.`, "stage");
      break;
    case "permits":
      pushEvent(s, "good", "AFE approved. The well is a go.");
      break;
    case "bop":
    case "cantilever":
    case "riser":
      pushEvent(s, "good", `Rig accepted on location. ${env.rig} on day rate: ${fmtMoney(env.dayRate)}/day.`);
      break;
    case "shutin": {
      d.status = "shut-in";
      d.flow = 0;
      shutInPressures(s);
      d.kill = killSheet(s);
      d.gainRate = 0;
      pushEvent(
        s,
        "warn",
        `Well shut in. SIDPP ${Math.round(d.sidpp)} psi, SICP ${Math.round(d.sicp)} psi, pit gain ${d.influx.toFixed(1)} bbl. Kill mud ${d.kill.kmw.toFixed(1)} ppg.`,
      );
      break;
    }
    case "kill": {
      const kmw = d.kill?.kmw ?? Math.ceil((porePressure(d) + 0.3) * 10) / 10;
      d.mw = Math.max(d.mw, kmw);
      d.kill = null;
      d.gainRate = 0;
      d.mwTarget = d.mw;
      d.pit = PIT_BASE;
      d.influx = 0;
      d.kick = false;
      d.lens = 0;
      d.sidpp = d.sicp = 0;
      d.status = "off-bottom";
      d.flow = SECTIONS[d.section].flowRange[0];
      pushEvent(s, "good", `Well killed with ${d.mw.toFixed(1)} ppg mud. Influx circulated out through the choke.`);
      break;
    }
    case "lcm":
      d.lcmBonus = Math.max(0, d.lcmBonus) + 0.5;
      d.losing = false;
      d.lossRate = 0;
      pushEvent(s, "good", "LCM pill spotted. The loss zone is plugged; keep ECD down.");
      break;
    case "trip":
      d.bitWear = 0;
      d.bits++;
      d.fatigue *= 0.35;
      d.washout = 0;
      d.flags.wash = false;
      d.status = "off-bottom";
      if (Math.random() < 0.035 && !d.flags.die && d.depth > 800) {
        d.flags.die = true;
        dropJunk(s, true, "A tong die slipped through the rotary table during the trip and fell to bottom. It will wreck the new bit: get it out first.");
        break;
      }
      pushEvent(s, "info", `New bit #${d.bits} on bottom. The string was inspected on the way out.`);
      break;
    case "free":
    case "pill":
      if (!ok) {
        d.tries++;
        pushEvent(
          s,
          "warn",
          t.id === "pill"
            ? "The pill soaked for hours but the pipe has not moved. Try again, or back off above the stuck point."
            : d.stuckBy === "diff"
              ? "Jarring did not move it: the mud pressure still holds the pipe against the sand. Spot a freeing pill."
              : "The string moved a few feet and packed off again. Work it once more, or back off above the stuck point.",
          "miss",
        );
        break;
      }
      d.cuttings = Math.min(d.cuttings, 0.25);
      d.status = "off-bottom";
      d.stuckBy = "";
      d.tries = 0;
      d.still = 0;
      pushEvent(s, "good", t.id === "pill" ? "The pill worked: the jars fired and the string came free." : "Pipe free. Circulate clean before drilling ahead.", "free");
      break;
    case "washout":
      d.washout = 0;
      d.flags.wash = false;
      d.fatigue *= 0.25;
      d.status = "off-bottom";
      pushEvent(s, "good", "Washed-out joint found and laid down before it parted. Stand-pipe pressure is back to normal.", "free");
      break;
    case "backoff":
      loseString(s, "stuck drill collars and BHA", "String backed off and pulled out. The stuck collars stay in the hole: top of fish at {top} ft MD.", d.depth - 420 - Math.random() * 260);
      break;
    case "overshot":
    case "magnet":
    case "basket":
    case "millup": {
      const f = d.fish!;
      if (!ok) {
        f.attempts++;
        pushEvent(
          s,
          "warn",
          t.id === "overshot"
            ? f.attempts === 1
              ? "The overshot could not get a grip: the fish top is ragged or packed in. Milling the top or washing over improves the odds."
              : "The grapple slipped off again. Check the economics: every run costs another round trip."
            : t.id === "magnet"
              ? "The magnet came up with a few shavings only. The junk is too heavy for it."
              : t.id === "basket"
                ? "The junk basket came back with a core but no steel. Run it again, or mill the junk up."
                : "Some steel is still turning under the mill. One more run should finish it.",
          "miss",
        );
        break;
      }
      const what =
        f.kind === "string"
          ? `Fish on! ${Math.round(f.base - f.top).toLocaleString("en-US")} ft of ${f.name} recovered`
          : t.id === "millup"
            ? "The junk is milled up and circulated out"
            : `Junk recovered: ${f.name}`;
      pushEvent(s, "good", `${what} after ${f.days.toFixed(1)} days. Run back in and drill ahead.`, "fished");
      d.fish = null;
      d.fished++;
      d.bitWear = 0;
      d.bits++;
      d.cuttings = 0.15;
      d.status = "off-bottom";
      break;
    }
    case "washover":
      d.fish!.washed = true;
      pushEvent(s, "info", "Washed over the fish: it is clean and loose all round. The next overshot run has a much better chance.");
      break;
    case "dress":
      d.fish!.dressed = true;
      pushEvent(s, "info", "Fish top milled square. Steel shavings on the ditch magnets, and the overshot can now swallow it.");
      break;
    case "sidetrack":
    case "window": {
      const k = kickoff(s);
      d.lost = [...d.lost, { ko: k.ko, to: d.depth, n: d.sidetracks.length, fish: d.fish ? { top: d.fish.top, base: d.fish.base } : null, window: k.window }];
      d.sidetracks = [...d.sidetracks, k.ko];
      pushEvent(
        s,
        "good",
        k.window
          ? `Window milled through the casing at ${Math.round(mdOf(s, k.ko)).toLocaleString("en-US")} ft. The new hole is in fresh rock, clear of the fish.`
          : `Kicked off the cement plug at ${Math.round(mdOf(s, k.ko)).toLocaleString("en-US")} ft. The old hole and the fish are left behind.`,
        "sidetrack",
      );
      d.depth = k.ko;
      d.fish = null;
      d.trace = d.trace.filter((x) => x.d <= k.ko);
      d.bitWear = 0;
      d.bits++;
      d.cuttings = 0;
      d.fatigue = 0.1;
      d.status = "off-bottom";
      break;
    }
    case "skid": {
      const plan = PLANS[s.nextPlan || openPlans(s)[0].id];
      s.wells = [...s.wells, recordOf(s)];
      s.wellStart = { cost: s.cost, day: s.day };
      s.nextPlan = "";
      s.drill = initialDrill(plan.id);
      s.drill.flow = SECTIONS[0].flowRange[0];
      for (const k of Object.keys(s.done)) {
        const stage = TASK[k]?.stage;
        if (k !== "test" && (stage === "drill" || stage === "evaluate" || stage === "complete")) delete s.done[k];
      }
      s.stage = "drill";
      setView(s, "section");
      pushEvent(s, "info", `Rig over slot ${plan.slot}. Spud ${wellName(s.wells.length)}: ${plan.name.toLowerCase()}.`, "spud");
      break;
    }
    case "condition":
      pushEvent(s, "info", "Hole clean and conditioned for logging.");
      break;
    case "logs":
      pushEvent(s, "good", "Logs recorded from TD to the intermediate shoe.");
      break;
    case "petro":
      if (s.wells.length) {
        const w = PLANS[d.plan];
        pushEvent(
          s,
          "good",
          w.role === "injector"
            ? "Logs confirm clean, water-filled sand below the oil-water contact: a good place to inject."
            : `${Math.round(w.perf[1] - w.perf[0]).toLocaleString("en-US")} ft of oil pay along the well. The development plan holds.`,
        );
        break;
      }
      pushEvent(s, "good", `Discovery! ${RESERVOIR.owc - RESERVOIR.goc} ft of oil pay below a ${RESERVOIR.goc - RESERVOIR.top} ft gas cap. Porosity 24%, water saturation 22%.`, "discovery");
      break;
    case "test": {
      const q = testRate(s);
      pushEvent(s, "good", `Well test: ${Math.round(q).toLocaleString("en-US")} bopd on a restricted choke. The well is commercial.`);
      break;
    }
    case "perforate":
      pushEvent(s, "good", `Perforated ${PLANS[d.plan].perf.map((x) => Math.round(mdOf(s, x)).toLocaleString("en-US")).join("–")} ft MD at 12 shots per foot.`);
      break;
    case "rigdown":
      pushEvent(s, "info", `Rig released after ${Math.round(s.day)} days with ${s.wells.length + 1} well${s.wells.length ? "s" : ""} on the pad. Spent so far: ${fmtMoney(s.cost)}.`);
      break;
    case "commission": {
      const p = s.prod;
      p.online = true;
      p.pi = env.pi * padOf(s).pi;
      p.capex = s.cost;
      p.cash = -s.cost;
      pushEvent(s, "good", `${env.facilityName} commissioned. Opening the choke: first oil!`, "first-oil");
      break;
    }
    case "esp":
      s.prod.espInstalled = true;
      s.prod.esp = true;
      s.prod.online = true;
      s.prod.dead = false;
      s.prod.cash -= taskCost(s, t);
      pushEvent(s, "good", "ESP installed and running. The pump lowers flowing bottom-hole pressure.");
      break;
    default:
      if (t.id.startsWith("case-")) {
        const i = Number(t.id.slice(5));
        d.casingSet = i + 1;
        d.lcmBonus = 0;
        d.cuttings = 0;
        d.washout = 0;
        d.flags.wash = false;
        d.fatigue *= 0.5;
        d.still = 0;
        if (i < SECTIONS.length - 1) {
          d.section = i + 1;
          d.status = "off-bottom";
          const next = SECTIONS[d.section];
          d.flow = next.flowRange[0];
          pushEvent(s, "good", `${SECTIONS[i].casing} casing cemented at ${Math.round(mdOf(s, sectionEnd(d, i))).toLocaleString("en-US")} ft MD. Next: ${next.holeLabel} ${next.name.toLowerCase()} hole.`);
        } else {
          d.status = "done";
          pushEvent(s, "good", `Well at TD and cased. ${d.kicks} kick${d.kicks === 1 ? "" : "s"}, ${s.npt.toFixed(1)} days of non-productive time.`, "td");
        }
      }
  }
}

export function advanceStage(s: FieldState) {
  if (!stageComplete(s) || s.task) return false;
  const i = stageIndex(s.stage);
  if (i >= STAGES.length - 1) return false;
  s.stage = STAGES[i + 1].id;
  const views: Record<StageId, ViewId> = {
    survey: "survey",
    plan: "section",
    rigup: "overview",
    drill: "section",
    evaluate: "section",
    complete: "section",
    produce: "facility",
  };
  setView(s, views[s.stage]);
  if (s.stage !== "drill") pushEvent(s, "info", `Phase ${i + 2}: ${STAGES[i + 1].title}.`, "stage");
  if (s.stage === "drill") {
    const d = s.drill;
    d.flow = SECTIONS[0].flowRange[0];
    // The well's own cost and time start at spud: the survey and the rig move belong to the whole pad.
    if (!s.wells.length) s.wellStart = { cost: s.cost, day: s.day };
    pushEvent(s, "info", `Spud! ${SECTIONS[0].holeLabel} hole. Set WOB and RPM, then drill ahead.`, "spud");
  }
  return true;
}

export function setOnBottom(s: FieldState, on: boolean) {
  const d = s.drill;
  if (s.stage !== "drill" || s.task) return;
  if (on && d.status === "off-bottom") d.status = "drilling";
  else if (!on && d.status === "drilling") d.status = "off-bottom";
}

/* ------------------------------------------------------------------ */
/* Drilling physics                                                    */
/* ------------------------------------------------------------------ */

function stepDrill(s: FieldState, h: number) {
  const d = s.drill;
  const env = ENVS[s.env];
  if (d.status === "done") return;
  s.day += h / 24;
  s.cost += (env.dayRate * h) / 24;

  const sec = SECTIONS[d.section];
  const { tvd, geo, inc } = posAt(d, d.depth);
  const f = formationAt(geo);
  const pp = ppAt(geo) + d.lens;
  const permeable = f.permeable || d.lens > 0;
  const minFlow = minFlowOf(d);
  const end = sectionEnd(d, d.section);

  // Mud weight drifts toward target: weighting up takes time.
  const rate = d.mwTarget > d.mw ? 0.5 : 0.9;
  d.mw += Math.sign(d.mwTarget - d.mw) * Math.min(Math.abs(d.mwTarget - d.mw), rate * h);

  const pumping = d.status !== "shut-in" ? d.flow : 0;
  const v = pumping / (sec.hole * sec.hole * 2.45);
  const apl = 0.07 * Math.pow(Math.max(0, v), 1.5) * Math.pow(Math.max(d.depth, 200) / 5000, 0.9);
  d.ecd = d.mw + apl;
  d.spp = sppAt(s, pumping);

  const onBottom = d.status === "drilling";
  if (onBottom) {
    const overbalance = d.mw - pp;
    const cleaning = 1 - 0.55 * d.cuttings;
    const live = d.wob > 2 && d.rpm > 10 && pumping > minFlow * 0.35;
    d.rop = live
      ? 85 *
        f.drill *
        Math.pow(d.wob / 25, 0.75) *
        Math.pow(d.rpm / 110, 0.55) *
        Math.exp(-0.32 * Math.max(-1.2, overbalance)) *
        (1 - 0.78 * d.bitWear) *
        Math.pow(17.5 / sec.hole, 0.25) *
        // Weight transfers poorly along a high-angle hole.
        (1 - 0.12 * Math.sin((inc * Math.PI) / 180)) *
        (1 - 0.35 * d.washout) *
        cleaning
      : 0;
    d.rop = Math.min(d.rop, 320);
    const before = d.depth;
    d.depth = Math.min(end, d.depth + d.rop * h);
    const drilled = d.depth - before;
    if (d.lens > 0 && !d.kick) d.lens = Math.max(0, d.lens - drilled * 0.004);
    d.bitWear = Math.min(1, d.bitWear + (drilled / (6500 * Math.sqrt(f.drill))) * Math.sqrt(d.rpm / 110) * (0.6 + d.wob / 60));
    d.avgRop = d.avgRop * 0.97 + d.rop * 0.03;

    // Drilling break in the overpressure ramp.
    if (f.id === "seal" && overbalance < 0.4 && d.rop > d.avgRop * 1.4 && !d.flags.break) {
      d.flags.break = true;
      pushEvent(s, "warn", "Drilling break! ROP jumped as overbalance shrinks: pore pressure is rising. Weight up.");
      s.speed = 1;
    }
    // Cuttings bed: generation vs removal.
    const gen = (d.rop / 90) * Math.pow(sec.hole / 12.25, 1.2) * 0.5;
    const removal = Math.max(0, pumping / minFlow - 0.45) * 1.5;
    d.cuttings = Math.min(1, Math.max(0, d.cuttings + (gen - removal) * h));
  } else {
    d.rop = 0;
    if (pumping > 0) d.cuttings = Math.max(0, d.cuttings - (pumping / minFlow) * 0.6 * h);
  }

  stepHazards(s, h, { onBottom, pumping, permeable, tvd, pp, inc, f });

  // Underbalanced shale: cavings, tight hole.
  if (!permeable && pp > d.mw + 0.25 && d.depth > 1000 && d.status !== "shut-in") {
    d.cuttings = Math.min(1, d.cuttings + 0.35 * h);
    if (!d.flags[`cav-${f.id}`]) {
      d.flags[`cav-${f.id}`] = true;
      pushEvent(s, "warn", `Splintery cavings at the shakers and rising torque in the ${f.name.toLowerCase()}. Mud weight is below pore pressure.`);
      s.speed = 1;
    }
  }

  // Stuck pipe.
  if (d.status === "drilling" && d.cuttings >= 0.98) stick(s, "pack", "Pack-off! The string is stuck in a cuttings bed. Flow was too low to clean the hole.");

  let gain = 0;
  // Kick: permeable rock with pressure above the bottom-hole pressure.
  const bhpEmw = d.status === "shut-in" ? Infinity : pumping > 50 ? d.ecd : d.mw;
  const under = pp - bhpEmw;
  if (permeable && under > 0 && d.status !== "shut-in" && d.status !== "fish" && d.status !== "stuck") {
    const q = 34 * under * (f.id === "reservoir" || d.lens > 0 ? 2.5 : 1);
    gain += q;
    d.influx += q * h;
    d.pit += q * h;
    if (!d.kick && d.influx > 3) {
      d.kick = true;
      if (!s.training) d.kicks++;
      d.status = d.status === "drilling" ? "off-bottom" : d.status;
      pushEvent(s, "alarm", `KICK! Pit gain ${d.influx.toFixed(1)} bbl and flow out rising in the ${f.name.toLowerCase()}. Shut the well in!`, "kick");
      s.speed = 1;
    }
    if (d.influx > 60) {
      if (!s.training) d.incidents++;
      d.status = "shut-in";
      shutInPressures(s);
      if (!s.training) s.npt += 2;
      s.day += 2;
      s.cost += env.dayRate * 2 + 1_500_000;
      d.kill = killSheet(s);
      pushEvent(s, "alarm", "Well control incident: gas at surface. The BOP was closed by the emergency system. 2 days and $1.5 M lost. Kill the well.", "incident");
    }
  }

  // Losses: ECD above the weakest exposed rock.
  const weak = weakPoint(d);
  if (pumping > 0 && d.ecd > weak && d.status !== "shut-in") {
    d.lossRate = 90 * (d.ecd - weak);
    gain -= d.lossRate;
    d.pit -= d.lossRate * h;
    if (!d.losing) {
      d.losing = true;
      pushEvent(s, "alarm", `Losses! ${Math.round(d.lossRate)} bbl/h going into the formation: ECD ${d.ecd.toFixed(2)} ppg is above the ${weak.toFixed(1)} ppg shoe strength.`);
      s.speed = 1;
    }
  } else {
    d.lossRate = 0;
    if (d.losing && pumping > 0 && d.ecd < weak - 0.15) {
      d.losing = false;
      pushEvent(s, "info", "Losses stopped: ECD back inside the window.");
    }
  }
  d.pit = Math.max(120, d.pit);
  if (d.status !== "shut-in") d.gainRate = d.gainRate + (gain - d.gainRate) * Math.min(1, h * 6);
  d.flowOut = pumping > 0 ? Math.max(0, 100 + (d.gainRate * 42 * 100) / (pumping * 60)) : d.kick && d.status !== "shut-in" ? 12 : 0;

  // Mud logging: total gas rises as overbalance shrinks and in hydrocarbon-bearing rock.
  const gasBase = f.id === "reservoir" ? (tvd < RESERVOIR.owc ? 120 : 15) : f.id === "seal" ? 8 : f.lith === "shale" ? 3 : 1.5;
  const gasTarget = pumping > 0 ? gasBase * (onBottom ? 1 : 0.35) * (1 + Math.max(0, 0.6 - (d.mw - pp)) * 4) + (d.kick ? 300 : 0) : d.gas;
  d.gas += (gasTarget - d.gas) * Math.min(1, h * 3);

  // d-exponent (normalised drillability) and mechanical specific energy.
  if (onBottom && d.rop > 0.5 && d.rpm > 0 && d.wob > 0) {
    const dexp = Math.log10(d.rop / (60 * d.rpm)) / Math.log10((12 * d.wob * 1000) / (1e6 * sec.hole));
    d.dxc = Math.max(0, dexp * (8.9 / Math.max(8.5, d.ecd)));
    const area = (Math.PI * sec.hole * sec.hole) / 4;
    const tq = onBottomTorque(d, inc) * 1000;
    d.mse = ((d.wob * 1000) / area + (120 * Math.PI * d.rpm * tq) / (area * d.rop)) / 1000;
  }
  const lastT = d.trace[d.trace.length - 1];
  if (onBottom && (!lastT || d.depth - lastT.d >= LOG_STEP)) {
    d.trace.push({ d: Math.round(d.depth), rop: Math.round(d.rop * 10) / 10, dxc: Math.round(d.dxc * 1000) / 1000, gas: Math.round(d.gas * 10) / 10, mw: Math.round(d.mw * 100) / 100 });
  }

  // Loads.
  const bf = 1 - d.mw / 65.5;
  const pipe = d.status === "fish" && d.fish?.kind === "string" ? d.fish.top : d.depth;
  // Only the vertical part of the string hangs on the hook; the rest lies on the hole wall.
  const hang = pipe < d.depth ? tvdAt(d, pipe) : tvd + (d.depth - tvd) * 0.12;
  const turning = d.status === "drilling";
  d.hookload = 70 + (hang + env.waterDepthFt) * 0.0215 * bf - (turning ? d.wob : 0) + (d.status === "stuck" ? 60 : 0);
  d.torque = d.status === "stuck" ? 0 : turning ? onBottomTorque(d, inc) * (1 + 1.6 * d.cuttings) : pipe * 0.0005 * (1 + d.cuttings);

  // A trained situation is over once the string is moving freely again.
  if (s.training && (d.status === "drilling" || d.status === "off-bottom") && !d.kick && !d.losing && d.washout === 0 && d.lens === 0) s.training = false;

  if (d.status === "drilling" && d.depth >= end - 0.01) {
    d.status = "section-td";
    d.rop = 0;
    if (d.section === SECTIONS.length - 1) pushEvent(s, "good", `TD reached at ${Math.round(mdOf(s)).toLocaleString("en-US")} ft MD. Run the production casing.`);
    else pushEvent(s, "good", `Section TD at ${Math.round(mdOf(s)).toLocaleString("en-US")} ft MD. Pull out and run ${sec.casing} casing.`);
    s.speed = 1;
  }
}

/** Surface torque on bottom in a clean hole, kft·lb. Pipe lying on the low side of the hole drags. */
function onBottomTorque(d: DrillState, inc: number) {
  return 2 + d.wob * SECTIONS[d.section].hole * 0.012 + d.depth * 0.0009 * (1 + 0.5 * Math.sin((inc * Math.PI) / 180));
}

/** String fatigue, washouts, twist-offs, lost cones, fractured limestone and differential sticking. */
function stepHazards(s: FieldState, h: number, c: { onBottom: boolean; pumping: number; permeable: boolean; tvd: number; pp: number; inc: number; f: Formation }) {
  const d = s.drill;
  if (d.kick || d.status === "shut-in" || d.status === "stuck" || d.status === "fish") return;
  const roll = (perHour: number) => Math.random() < perHour * h;

  if (c.onBottom) {
    d.still = 0;
    d.fatigue += h * 0.012 * Math.pow(d.rpm / 120, 2) * Math.pow(Math.max(0, d.torque) / 18, 1.5) * (1 + c.inc / 45);
    if (d.depth > 800 && d.washout === 0 && roll(0.11 * Math.pow(Math.max(0, d.fatigue - 0.4), 2))) {
      d.washout = 0.02;
      d.flags.wash = false;
    }
    if (d.bitWear > 0.9 && d.depth > 500 && roll(1.6 * (d.bitWear - 0.88))) {
      dropJunk(s, false, "The worn-out bit lost two cones. Torque is erratic and the bit makes no progress: junk in the hole.");
      return;
    }
    if (d.torque > 32 && roll(0.25 * (d.torque - 32))) {
      loseString(s, "drill collars and BHA", "Twist-off! Torque exceeded the strength of a tool joint. Hookload and pressure dropped. Top of fish at {top} ft MD.");
      return;
    }
    if (c.f.id === "limestone" && !d.flags.vug && !s.training && roll(0.0035)) {
      d.flags.vug = true;
      d.lcmBonus += d.ecd - 0.3 - weakPoint(d);
      pushEvent(s, "warn", "The bit dropped two feet: an open fracture in the limestone. Returns are falling.");
      s.speed = 1;
    }
  } else if (c.permeable && d.status === "off-bottom" && d.depth > shoeDepth(d) + 60) {
    // Pipe at rest across permeable rock with a big overbalance gets held by the mud cake.
    const dp = (d.mw - c.pp) * 0.052 * c.tvd;
    d.still += h * (d.rpm > 40 ? 0.3 : 1);
    if (dp > 450 && d.still > 0.8) {
      if (!d.flags.still) {
        d.flags.still = true;
        pushEvent(s, "warn", `${Math.round(dp).toLocaleString("en-US")} psi of overbalance across a permeable sand with the string at rest. Keep it moving or it will stick.`);
        s.speed = 1;
      }
      if (roll(((dp - 400) / 600) * 0.4))
        stick(s, "diff", "Differentially stuck! Circulation is normal, but the pipe will not move up, down or around: the overbalance holds it in the filter cake.");
    }
  }

  // A washout grows as the mud jet cuts the crack wider.
  if (d.washout > 0 && c.pumping > 100) {
    d.washout += h * 0.055 * (d.status === "drilling" ? 1 : 0.5);
    if (d.washout > 0.22 && !d.flags.wash) {
      d.flags.wash = true;
      s.speed = 1;
      pushEvent(s, "alarm", "Stand-pipe pressure is falling with the same pump strokes: washout in the drill string. Trip out before it parts.", "washout");
    }
    if (d.washout >= 1) loseString(s, "drill pipe, collars and BHA", "Twist-off! The washed-out joint parted. Hookload dropped by the weight of the lost string. Top of fish at {top} ft MD.");
  }
}

/* ------------------------------------------------------------------ */
/* Production                                                          */
/* ------------------------------------------------------------------ */

const RF_MAX = 0.34;
const PAB = 1400;

function vogel(qmax: number, pwf: number, pr: number) {
  const x = Math.min(1, Math.max(0, pwf / pr));
  return qmax * (1 - 0.2 * x - 0.8 * x * x);
}

export function testRate(s: FieldState) {
  const pr = reservoirPressure(s.env);
  return vogel((ENVS[s.env].pi * pr) / 1.8, pr * 0.78, pr) * 0.98;
}

/** Lowest flowing bottom-hole pressure the well can reach: tubing head + fluid column, or the ESP intake. */
export function liftOf(s: FieldState) {
  const p = s.prod;
  const tvd = RESERVOIR.perfTop + ENVS[s.env].waterDepthFt;
  const grad = 0.29 + 0.15 * p.wc - Math.min(0.06, (p.gor - 650) / 20000);
  const pwh = s.env === "onshore" ? 220 : s.env === "shallow" ? 320 : 650;
  return { grad, pwh, tvd, floor: p.esp ? 750 : pwh + grad * tvd, qmax: (p.pi * p.pr) / 1.8 };
}

export { vogel };

function stepProd(s: FieldState, days: number) {
  const p = s.prod;
  const env = ENVS[s.env];
  if (p.ended) return;
  p.day += days;
  s.day += days;
  const pi0 = reservoirPressure(s.env);
  const tvd = RESERVOIR.perfTop + env.waterDepthFt;
  const pad = padOf(s);
  const fac = facilityOf(s);
  const support = pad.injectors > 0 ? 1 : 0;
  const rf = p.cumOil / pad.stoiip;
  // Injected water replaces part of the produced volume, so pressure falls more slowly and more oil is swept out.
  p.pr = pi0 - (pi0 - PAB) * Math.pow(Math.min(1, rf / (RF_MAX + 0.08 * support)), 0.85) * (1 - 0.42 * support);
  const pb = pi0 * 0.62;
  // Horizontal wells draw the reservoir down less, so water cones in later.
  const rfw = pad.pi > 2.5 ? 0.08 : 0.06;
  p.wc = rf < rfw ? 0 : Math.min(0.94, Math.pow((rf - rfw) / (0.27 + 0.06 * support), 1.25));
  p.gor = p.pr >= pb ? 650 : 650 + (pb - p.pr) * 1.7;

  // Flowing bottom-hole pressure: wellhead + fluid column, or the ESP's intake pressure.
  const { grad, pwh, floor: pwfMin } = liftOf(s);
  const choke = p.choke / 100;
  p.dead = !p.esp && p.pr <= pwfMin + 110;
  let liquid = 0;
  if (!p.dead && choke > 0) {
    p.pwf = pwfMin + (p.pr - pwfMin) * Math.pow(1 - choke, 1.4);
    liquid = vogel((p.pi * p.pr) / 1.8, p.pwf, p.pr);
  } else {
    p.pwf = p.pr;
  }
  let oil = liquid * (1 - p.wc);
  p.constrained = false;
  if (oil > fac.oilCap) {
    oil = fac.oilCap;
    p.constrained = true;
  }
  if (oil / Math.max(0.05, 1 - p.wc) > fac.liquidCap) {
    oil = fac.liquidCap * (1 - p.wc);
    p.constrained = true;
  }
  const water = p.wc >= 1 ? 0 : (oil * p.wc) / (1 - p.wc);
  p.oil = oil;
  p.water = water;
  p.winj = support && oil > 0 ? (oil * 1.25 + water) * 0.9 : 0;
  p.gas = (oil * p.gor) / 1e6;
  p.cumOil += oil * days;
  p.cumWater += water * days;
  p.cumGas += p.gas * days;
  p.peak = Math.max(p.peak, oil);
  p.revenueDay = oil * p.price;
  p.opexDay = oil * env.opexPerBbl + (p.esp ? 2500 * pad.producers : 0) + water * 0.6 + p.winj * 0.35;
  p.cumOpex += p.opexDay * days;
  p.cash += (p.revenueDay - p.opexDay) * days;
  p.thp = p.dead || choke <= 0 ? (p.dead ? 0 : Math.max(0, p.pr - grad * tvd)) : Math.max(60, pwh * (0.55 + 0.9 * (1 - choke)) * Math.min(1.4, liquid / (4000 * pad.producers) + 0.6));
  // Onshore EPF has no gas export: what the generators don't burn is flared. FPSOs reinject most of it.
  p.fuel = Math.min(p.gas, s.env === "onshore" ? 0.8 : 3.5);
  p.flared = s.env === "onshore" ? Math.max(0, p.gas - p.fuel) : Math.max(0, p.gas - p.fuel) * 0.04;
  p.co2 += (p.fuel + p.flared) * 54 * days;

  // Storage and offloading.
  if (p.offload > 0 && !(s.weather.kind === "storm" && s.env !== "onshore")) {
    p.offload += days / (s.env === "onshore" ? 1.2 : 3);
    p.tank = Math.max(0, p.tank - env.storageBbl * 0.8 * (days / (s.env === "onshore" ? 1.2 : 3)));
    if (p.offload >= 1) {
      p.offload = 0;
      p.offloads++;
    }
  }
  p.tank = Math.min(env.storageBbl, p.tank + oil * days);
  if (p.offload === 0 && p.tank > env.storageBbl * 0.9) {
    p.offload = 0.0001;
    pushEvent(s, "info", `${env.offload} offloading ${fmtK(env.storageBbl * 0.8)} bbl of crude.`, "offload");
  }

  const last = p.history[p.history.length - 1];
  if (!last || p.day - last.d >= 5) p.history.push({ d: p.day, o: oil, w: water, p: p.pr });

  // Milestones.
  const m = p.flags;
  if (!m.wc && p.wc > 0.02) {
    m.wc = true;
    pushEvent(s, "warn", "Water breakthrough: the oil-water contact has coned up to the perforations.");
  }
  if (!m.pb && p.pr < pb) {
    m.pb = true;
    pushEvent(s, "warn", "Reservoir pressure is below bubble point: gas comes out of solution and the GOR climbs.");
  }
  if (!m.mm && p.cumOil > 1e6) {
    m.mm = true;
    pushEvent(s, "good", "1 million barrels produced!", "million");
  }
  if (p.paybackDay === null && p.cash >= 0) {
    p.paybackDay = p.day;
    pushEvent(s, "good", `Payback! The field has repaid every dollar spent after ${Math.round(p.day)} days of production.`, "payback");
  }
  if (p.dead && !m.dead) {
    m.dead = true;
    pushEvent(s, "alarm", "The well has died: the fluid column is heavier than the reservoir can lift. Install an ESP.", "dead");
    s.speed = 1;
  }
  if (p.constrained && !m.cap) {
    m.cap = true;
    pushEvent(s, "info", `Facility at capacity (${fmtK(fac.oilCap)} bopd oil / ${fmtK(fac.liquidCap)} blpd liquid).`);
  }
  const econLimit = (env.opexPerBbl * 1.0 + 2) * 12;
  if (p.day > 400 && ((oil < econLimit && !p.dead) || p.day > 9000 || (p.dead && p.espInstalled))) {
    p.ended = true;
    p.online = false;
    pushEvent(s, "good", `Economic limit reached after ${(p.day / 365).toFixed(1)} years. Ultimate recovery ${fmtMM(p.cumOil)} bbl.`, "end");
  }
}

/* ------------------------------------------------------------------ */
/* Clock                                                               */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Weather                                                             */
/* ------------------------------------------------------------------ */

/** Operations that stop in a storm: vessel and rig moves, heavy lifts and subsea work. */
const MARINE = new Set(["skid", "acquire", "tow", "legs", "hull", "cantilever", "moor", "ballast", "riser", "rigdown", "tree", "commission"]);
const LIFTS = new Set(["skid", "movein", "mast", "rigdown"]);

/** True when the current operation is waiting on weather. */
export function weatherHolds(s: FieldState) {
  if (s.weather.kind !== "storm" || !s.task) return false;
  return s.env === "onshore" ? LIFTS.has(s.task.id) : MARINE.has(s.task.id);
}

function stepWeather(s: FieldState, realDt: number) {
  const w = s.weather;
  if (w.left > 0) {
    w.left -= realDt;
    if (w.left <= 0) {
      if (w.kind === "storm")
        pushEvent(s, "good", w.wow > 0.01 ? `Weather window. Operations resume after ${Math.round(w.wow * 24)} h waiting on weather.` : "The storm has passed.");
      w.kind = "clear";
      w.left = 0;
      w.wow = 0;
    }
    return;
  }
  if (s.clock < 25 || s.prod.ended) return;
  const offshore = s.env !== "onshore";
  if (Math.random() < realDt / (offshore ? 75 : 160)) {
    w.kind = "storm";
    w.left = 14 + Math.random() * 12;
    pushEvent(
      s,
      "warn",
      offshore
        ? "Storm warning: 40-knot winds and 5 m seas. Vessel moves, jacking, anchor handling and subsea work stop until it passes."
        : "Thunderstorm over the location: crane lifts and rig moves stop until the lightning passes.",
      "weather",
    );
  } else if (Math.random() < realDt / 150) {
    w.kind = "rain";
    w.left = 15 + Math.random() * 15;
  }
}

export function advance(s: FieldState, realDt: number) {
  if (!s.started || s.paused || !(realDt > 0)) return;
  const k = realDt * s.speed;
  s.clock += realDt;
  stepWeather(s, realDt);
  if (s.task && weatherHolds(s)) {
    // Waiting on weather: the clock and the day rate keep running.
    const days = k * 0.08;
    s.day += days;
    s.npt += days;
    s.weather.wow += days;
    // Fast-forward also brings the end of the storm closer, so a wait costs the same at any speed.
    s.weather.left = Math.max(0.001, s.weather.left - (k - realDt));
    if (TASK[s.task.id].rig || s.env !== "onshore") s.cost += ENVS[s.env].dayRate * days;
    return;
  }
  if (s.task) {
    s.task.t += s.task.id === "shutin" ? realDt : Math.min(k, realDt * 4);
    if (s.task.t >= s.task.dur) finishTask(s);
    return;
  }
  if (s.stage === "drill") stepDrill(s, k * DRILL_HOURS_PER_SEC);
  else if (s.stage === "produce" && s.prod.online) stepProd(s, k * PROD_DAYS_PER_SEC);
}

/* ------------------------------------------------------------------ */
/* Coaching                                                            */
/* ------------------------------------------------------------------ */

/** A short hint for what a good crew would be watching right now. */
export function tipOf(s: FieldState): string | null {
  const d = s.drill;
  if (s.stage === "drill") {
    if (d.status === "done") return null;
    const sec = SECTIONS[d.section];
    const { geo, inc } = posAt(d, d.depth);
    const f = formationAt(geo);
    const pp = porePressure(d);
    const minFlow = minFlowOf(d);
    if (d.status === "fish")
      return d.fish?.kind === "junk"
        ? "Never drill on junk: it destroys bits in minutes. Try the magnet for small pieces, the junk basket for cones, and mill it up if they will not come."
        : "Compare the days spent with the economic limit. If the overshot keeps missing, wash over and mill the fish top, or cut your losses and sidetrack.";
    if (d.washout > 0 && d.flags.wash) return "Pressure falling at constant strokes means mud is short-cutting through a hole in the pipe. Every hour makes a twist-off more likely.";
    if (d.status === "shut-in") return "Read SIDPP once it stabilises: kill mud weight = MW + SIDPP ÷ (0.052 × TVD). Hold casing pressure below MAASP.";
    if (d.status === "stuck" && d.stuckBy === "diff") return "Full returns but no movement in any direction is the signature of differential sticking. Cut the overbalance and break the filter cake with a spotting fluid.";
    if (d.status === "stuck") return "Pack-offs come from poor hole cleaning. After freeing the pipe keep the annular velocity above the minimum.";
    if (d.flow < minFlow) return `Flow is below the ${minFlow} gpm needed to lift cuttings in ${sec.holeLabel} hole. The cuttings bed will build.`;
    if (f.id === "seal" || (geo > 6900 && geo < RESERVOIR.top))
      return d.mw < pp + 0.3
        ? "Transition zone: a falling d-exponent, rising background gas and a drilling break mean pore pressure is climbing. Weight up ahead of it."
        : "Overbalance is good. Watch the d-exponent trend on the mud log for any reversal.";
    if (geo > SECTIONS[1].to && d.mw < 11.4) return "The reservoir is overpressured (≈11.3 ppg). Get the mud weight up before you drill into it.";
    if (d.bitWear > 0.6) return "Worn bit: ROP is falling while MSE climbs. Compare the trip time to the time lost drilling slowly.";
    if (d.ecd > weakPoint(d) - 0.25) return "ECD is close to the shoe strength. Lower the flow or mud weight before you break the formation down.";
    if (d.fatigue > 0.55) return "The string has many rotating hours at high torque. Ease the RPM and inspect it on the next trip: fatigue cracks become washouts.";
    if (inc > 30 && inc < 65) return `Inclination ${Math.round(inc)}°: cuttings beds slide down the low side here. Hold at least ${minFlow} gpm and keep the string rotating.`;
    if (inc >= 85) return "Landed. Stay between the gas cap above and the water below: every foot in the oil column adds inflow.";
    if (d.mse > 0 && d.mse > 3 * 30) return "High MSE: energy is going into friction, not rock. Try less WOB or more RPM.";
    return "Push WOB and RPM for ROP, but keep flow above the cleaning minimum and the ECD inside the window.";
  }
  if (s.stage === "produce" && s.prod.online) {
    const p = s.prod;
    if (p.dead) return "Natural flow has stopped. Artificial lift (ESP) drops the flowing bottom-hole pressure so the well flows again.";
    if (p.constrained) return "The facility is full. Opening the choke further only depletes the reservoir without selling more oil.";
    if (!p.espInstalled && p.pr - liftOf(s).floor < 600) return "Reservoir pressure is now barely above the weight of the fluid column. An ESP would restore the drawdown before the well dies.";
    if (p.wc > 0.5) return "High water cut: every barrel of water costs money to separate and dispose of. Watch the opex per day.";
    if (p.choke > 80) return "A wide-open choke gives the highest rate today but drains pressure and pulls water in sooner.";
    return "The nodal chart shows the operating point where the reservoir inflow (IPR) meets the tubing and choke (VLP).";
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

export function grade(s: FieldState) {
  const d = drillTotals(s);
  let score = 100;
  score -= d.kicks * 8 + d.incidents * 25;
  score -= Math.min(30, (s.npt / Math.max(1, s.day)) * 300);
  if (s.prod.paybackDay === null) score -= 25;
  else score -= Math.min(15, s.prod.paybackDay / 120);
  score = Math.max(0, Math.round(score));
  const letter = score >= 90 ? "A" : score >= 78 ? "B" : score >= 65 ? "C" : score >= 50 ? "D" : "E";
  return { score, letter };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function fmtMoney(v: number) {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)} B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)} M`;
  if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)} k`;
  return `${sign}$${Math.round(a)}`;
}
export function fmtMM(v: number) {
  return v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)} MM` : fmtK(v);
}
export function fmtK(v: number) {
  return v >= 1e3 ? `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : String(Math.round(v));
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

/** Observable wrapper so React can subscribe to a mutable simulation. */
export class FieldStore {
  state: FieldState;
  private version = 0;
  private listeners = new Set<() => void>();
  private sinceEmit = 0;

  constructor(env: Env = "onshore") {
    this.state = initialState(env);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  emit() {
    this.version++;
    this.sinceEmit = 0;
    this.listeners.forEach((l) => l());
  }

  /** Called every animation frame. Notifies React at most ~10 times a second. */
  tick(dt: number) {
    advance(this.state, Math.min(dt, 0.1));
    this.sinceEmit += dt;
    if (this.sinceEmit > 0.1) this.emit();
  }

  act(fn: (s: FieldState) => void) {
    fn(this.state);
    this.emit();
  }

  reset(env: Env) {
    this.state = initialState(env);
    this.emit();
  }

  /** Continue a saved campaign. */
  load(state: FieldState) {
    this.state = state;
    this.emit();
  }
}
