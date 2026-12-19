/*
 * Field Life simulator: a whole oilfield campaign, from seismic acquisition to the end of
 * field life. Framework-free: the 3D world and the HUD both read the same mutable state.
 *
 * Depths are feet below the mudline (ground level onshore, seabed offshore). Displayed
 * measured depths add the rig's RKB-to-mudline distance. The models are deliberately
 * simplified for teaching: they reproduce the right trends and trade-offs, not field data.
 */

export type Env = "onshore" | "shallow" | "deep";
export type Weather = "clear" | "rain" | "storm";
export type StageId = "survey" | "plan" | "rigup" | "drill" | "evaluate" | "complete" | "produce";
export type ViewId = "overview" | "survey" | "rig" | "section" | "facility" | "subsea";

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

/** Anticline: layers deepen away from the crest. `r` is horizontal distance in scene units. */
export const FOLD_SIGMA = 175;
export function foldAmp(top: number) {
  return 60 + top * 0.08;
}
export function horizonDepth(top: number, r: number) {
  return top + foldAmp(top) * (1 - Math.exp(-(r * r) / (2 * FOLD_SIGMA * FOLD_SIGMA)));
}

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
    desc: `Pull out of hole, run ${sec.casing} casing to ${sec.to.toLocaleString("en-US")} ft and pump cement up the annulus. Cement seals the rock behind the pipe so the next section can be drilled with heavier mud.`,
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
    days: (s) => 0.15 + (s.drill.depth / 1000) * 0.06,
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
    desc: "Jar, pump and work the string until it comes free, then circulate the cuttings bed out. Keep flow above the hole-cleaning minimum to stop it happening again.",
    dur: 6,
    days: 1.2,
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
    cost: (s) => (s.env === "deep" ? 22_000_000 : s.env === "shallow" ? 35_000_000 : 450_000),
    rig: true,
    view: "rig",
  },
  {
    id: "rigdown",
    stage: "complete",
    title: { default: "Rig down & move off", shallow: "Jack down & tow off", deep: "Pull anchors & move off" },
    button: "Release the rig",
    desc: "The rig is released to its next well. From here the field is run by the production team.",
    dur: 8,
    days: (s) => (s.env === "onshore" ? 3 : 2),
    rig: true,
    view: "overview",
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
    cost: (s) => ENVS[s.env].facilityCapex,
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
    cost: (s) => ENVS[s.env].espCost,
    view: "section",
  },
];

export const TASK = Object.fromEntries(TASKS.map((t) => [t.id, t])) as Record<string, TaskDef>;

export function stageTasks(stage: StageId, env: Env) {
  return TASKS.filter((t) => t.stage === stage && !t.dynamic && (!t.envs || t.envs.includes(env)));
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export type DrillStatus = "off-bottom" | "drilling" | "shut-in" | "stuck" | "section-td" | "done";

export type DrillState = {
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

export type EventTag = "discovery" | "first-oil" | "payback" | "td" | "million" | "stage" | "spud" | "kick" | "incident" | "offload" | "dead" | "end" | "weather";
export type FieldEvent = { id: number; at: string; kind: "info" | "good" | "warn" | "alarm"; text: string; t?: number; tag?: EventTag };

export type FieldState = {
  env: Env;
  started: boolean;
  stage: StageId;
  done: Record<string, true>;
  task: { id: string; t: number; dur: number } | null;
  day: number;
  cost: number;
  npt: number;
  speed: 1 | 4 | 16;
  paused: boolean;
  /** Simulated weather. `left` is real seconds until it clears; `wow` is days lost waiting on weather this spell. */
  weather: { kind: Weather; left: number; wow: number };
  drill: DrillState;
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

export function initialDrill(): DrillState {
  return {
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
  if (s.done[id]) return 1;
  if (s.task?.id === id) return Math.min(1, s.task.t / s.task.dur);
  return 0;
}

export const stageIndex = (id: StageId) => STAGES.findIndex((x) => x.id === id);

export function mdOf(s: FieldState, depth = s.drill.depth) {
  return depth + ENVS[s.env].rkbFt;
}

export function shoeDepth(d: DrillState) {
  return d.casingSet > 0 ? SECTIONS[d.casingSet - 1].to : 0;
}

/** Weakest exposed formation strength: the last casing shoe (or the conductor). */
export function weakPoint(d: DrillState) {
  return (d.casingSet > 0 ? fgAt(shoeDepth(d)) : 11.2) + d.lcmBonus;
}

export function stageComplete(s: FieldState, stage: StageId = s.stage) {
  if (stage === "drill") return Boolean(s.done[`case-${SECTIONS.length - 1}`]);
  if (stage === "produce") return s.prod.ended;
  return stageTasks(stage, s.env).every((t) => s.done[t.id]);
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
export function influxFluid(depth: number): { grad: number; name: string } {
  const f = formationAt(depth);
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
  return Math.pow(flow / 1000, 1.85) * 3200 * Math.pow(mw / 10, 0.8) * (0.6 + (0.4 * d.depth) / 9000) * Math.pow(12.25 / sec.hole, 0.8);
}

function shutInPressures(s: FieldState) {
  const d = s.drill;
  const env = ENVS[s.env];
  const tvd = d.depth + env.waterDepthFt;
  d.sidpp = Math.max(0, (ppAt(d.depth) - d.mw) * 0.052 * tvd);
  const h = d.influx / annCap(SECTIONS[d.section].hole);
  d.sicp = d.sidpp + Math.max(0, h) * (d.mw * 0.052 - influxFluid(d.depth).grad);
}

/** Wait & Weight kill sheet from the shut-in readings. */
export function killSheet(s: FieldState): KillSheet {
  const d = s.drill;
  const env = ENVS[s.env];
  const sec = SECTIONS[d.section];
  const tvd = d.depth + env.waterDepthFt;
  const kmw = Math.ceil((d.mw + d.sidpp / (0.052 * tvd) + 0.05) * 10) / 10;
  const scrFlow = sec.flowRange[0] / 2;
  const scr = sppAt(s, scrFlow);
  const h = Math.max(1, d.influx / annCap(sec.hole));
  const influxGrad = d.mw * 0.052 - (d.sicp - d.sidpp) / h;
  const influxType = influxGrad < 0.25 ? "gas" : influxGrad < 0.38 ? "oil / gas mix" : "water";
  const shoe = shoeDepth(d) || 120;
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
/* Actions                                                             */
/* ------------------------------------------------------------------ */

export type Availability = { ok: boolean; reason?: string };

export function canStart(s: FieldState, id: string): Availability {
  const t = TASK[id];
  if (!t) return { ok: false };
  if (s.task) return { ok: false, reason: "Another operation is in progress." };
  if (s.done[id] && !["trip", "lcm", "free", "shutin", "kill"].includes(id)) return { ok: false, reason: "Done." };
  if (t.stage !== s.stage) return { ok: false, reason: "Not in this phase." };
  const d = s.drill;
  if (!t.dynamic) {
    const list = stageTasks(s.stage, s.env);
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
      return d.status === "stuck" ? { ok: true } : { ok: false };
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
  if (t.view) setView(s, t.view);
  if (id === "esp") s.prod.online = false;
  return true;
}

function taskDays(s: FieldState, t: TaskDef) {
  return typeof t.days === "function" ? t.days(s) : t.days;
}
function taskCost(s: FieldState, t: TaskDef) {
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
  if (t.npt) s.npt += days;
  const d = s.drill;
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
      const kmw = d.kill?.kmw ?? Math.ceil((ppAt(d.depth) + 0.3) * 10) / 10;
      d.mw = Math.max(d.mw, kmw);
      d.kill = null;
      d.gainRate = 0;
      d.mwTarget = d.mw;
      d.pit = PIT_BASE;
      d.influx = 0;
      d.kick = false;
      d.sidpp = d.sicp = 0;
      d.status = "off-bottom";
      d.flow = SECTIONS[d.section].flowRange[0];
      pushEvent(s, "good", `Well killed with ${d.mw.toFixed(1)} ppg mud. Influx circulated out through the choke.`);
      break;
    }
    case "lcm":
      d.lcmBonus += 0.5;
      d.losing = false;
      d.lossRate = 0;
      pushEvent(s, "good", "LCM pill spotted. The loss zone is plugged; keep ECD down.");
      break;
    case "trip":
      d.bitWear = 0;
      d.bits++;
      d.status = "off-bottom";
      pushEvent(s, "info", `New bit #${d.bits} on bottom.`);
      break;
    case "free":
      d.cuttings = 0.25;
      d.status = "off-bottom";
      pushEvent(s, "info", "Pipe free. Circulate clean before drilling ahead.");
      break;
    case "condition":
      pushEvent(s, "info", "Hole clean and conditioned for logging.");
      break;
    case "logs":
      pushEvent(s, "good", "Logs recorded from TD to the intermediate shoe.");
      break;
    case "petro":
      pushEvent(s, "good", `Discovery! ${RESERVOIR.owc - RESERVOIR.goc} ft of oil pay below a ${RESERVOIR.goc - RESERVOIR.top} ft gas cap. Porosity 24%, water saturation 22%.`, "discovery");
      break;
    case "test": {
      const q = testRate(s);
      pushEvent(s, "good", `Well test: ${Math.round(q).toLocaleString("en-US")} bopd on a restricted choke. The well is commercial.`);
      break;
    }
    case "perforate":
      pushEvent(s, "good", `Perforated ${RESERVOIR.perfTop.toLocaleString("en-US")}–${RESERVOIR.perfBase.toLocaleString("en-US")} ft at 12 shots per foot.`);
      break;
    case "rigdown":
      pushEvent(s, "info", `Rig released after ${Math.round(s.day)} days. Well cost so far: ${fmtMoney(s.cost)}.`);
      break;
    case "commission": {
      const p = s.prod;
      p.online = true;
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
        if (i < SECTIONS.length - 1) {
          d.section = i + 1;
          d.status = "off-bottom";
          const next = SECTIONS[d.section];
          d.flow = next.flowRange[0];
          pushEvent(s, "good", `${SECTIONS[i].casing} casing cemented at ${SECTIONS[i].to.toLocaleString("en-US")} ft. Next: ${next.holeLabel} ${next.name.toLowerCase()} hole.`);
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
  const f = formationAt(d.depth);
  const pp = ppAt(d.depth);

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
    const live = d.wob > 2 && d.rpm > 10 && pumping > sec.minFlow * 0.35;
    d.rop = live
      ? 85 *
        f.drill *
        Math.pow(d.wob / 25, 0.75) *
        Math.pow(d.rpm / 110, 0.55) *
        Math.exp(-0.32 * Math.max(-1.2, overbalance)) *
        (1 - 0.78 * d.bitWear) *
        Math.pow(17.5 / sec.hole, 0.25) *
        cleaning
      : 0;
    d.rop = Math.min(d.rop, 320);
    const before = d.depth;
    d.depth = Math.min(sec.to, d.depth + d.rop * h);
    const drilled = d.depth - before;
    d.bitWear = Math.min(1, d.bitWear + (drilled / (6500 * Math.sqrt(f.drill))) * Math.sqrt(d.rpm / 110) * (0.6 + d.wob / 60));
    d.avgRop = d.avgRop * 0.97 + d.rop * 0.03;

    // Drilling break in the overpressure ramp.
    if (f.id === "seal" && overbalance < 0.4 && d.rop > d.avgRop * 1.4 && !d.flags.break) {
      d.flags.break = true;
      pushEvent(s, "warn", "Drilling break! ROP jumped as overbalance shrinks: pore pressure is rising. Weight up.");
      s.speed = 1;
    }
    // Cuttings bed: generation vs removal.
    const gen = (d.rop / 90) * Math.pow(sec.hole / 12.25, 2) * 0.55;
    const removal = Math.max(0, pumping / sec.minFlow - 0.6) * 1.15;
    d.cuttings = Math.min(1, Math.max(0, d.cuttings + (gen - removal) * h));
  } else {
    d.rop = 0;
    if (pumping > 0) d.cuttings = Math.max(0, d.cuttings - (pumping / sec.minFlow) * 0.6 * h);
  }

  // Underbalanced shale: cavings, tight hole.
  if (!f.permeable && pp > d.mw + 0.25 && d.depth > 1000 && d.status !== "shut-in") {
    d.cuttings = Math.min(1, d.cuttings + 0.35 * h);
    if (!d.flags[`cav-${f.id}`]) {
      d.flags[`cav-${f.id}`] = true;
      pushEvent(s, "warn", `Splintery cavings at the shakers and rising torque in the ${f.name.toLowerCase()}. Mud weight is below pore pressure.`);
      s.speed = 1;
    }
  }

  // Stuck pipe.
  if (onBottom && d.cuttings >= 0.98) {
    d.status = "stuck";
    d.rop = 0;
    pushEvent(s, "alarm", "Pack-off! The string is stuck in a cuttings bed. Flow was too low to clean the hole.");
    s.speed = 1;
  }

  let gain = 0;
  // Kick: permeable rock with pressure above the bottom-hole pressure.
  const bhpEmw = d.status === "shut-in" ? Infinity : pumping > 50 ? d.ecd : d.mw;
  const under = pp - bhpEmw;
  if (f.permeable && under > 0 && d.status !== "shut-in") {
    const q = 34 * under * (f.id === "reservoir" ? 2.5 : 1);
    gain += q;
    d.influx += q * h;
    d.pit += q * h;
    if (!d.kick && d.influx > 3) {
      d.kick = true;
      d.kicks++;
      d.status = d.status === "drilling" ? "off-bottom" : d.status;
      pushEvent(s, "alarm", `KICK! Pit gain ${d.influx.toFixed(1)} bbl and flow out rising in the ${f.name.toLowerCase()}. Shut the well in!`, "kick");
      s.speed = 1;
    }
    if (d.influx > 60) {
      d.incidents++;
      d.status = "shut-in";
      shutInPressures(s);
      s.npt += 2;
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
  const gasBase = f.id === "reservoir" ? (d.depth < RESERVOIR.owc ? 120 : 15) : f.id === "seal" ? 8 : f.lith === "shale" ? 3 : 1.5;
  const gasTarget = pumping > 0 ? gasBase * (onBottom ? 1 : 0.35) * (1 + Math.max(0, 0.6 - (d.mw - pp)) * 4) + (d.kick ? 300 : 0) : d.gas;
  d.gas += (gasTarget - d.gas) * Math.min(1, h * 3);

  // d-exponent (normalised drillability) and mechanical specific energy.
  if (onBottom && d.rop > 0.5 && d.rpm > 0 && d.wob > 0) {
    const dexp = Math.log10(d.rop / (60 * d.rpm)) / Math.log10((12 * d.wob * 1000) / (1e6 * sec.hole));
    d.dxc = Math.max(0, dexp * (8.9 / Math.max(8.5, d.ecd)));
    const area = (Math.PI * sec.hole * sec.hole) / 4;
    const tq = (2 + d.wob * sec.hole * 0.012 + d.depth * 0.0009) * 1000;
    d.mse = ((d.wob * 1000) / area + (120 * Math.PI * d.rpm * tq) / (area * d.rop)) / 1000;
  }
  const lastT = d.trace[d.trace.length - 1];
  if (onBottom && (!lastT || d.depth - lastT.d >= LOG_STEP)) {
    d.trace.push({ d: Math.round(d.depth), rop: Math.round(d.rop * 10) / 10, dxc: Math.round(d.dxc * 1000) / 1000, gas: Math.round(d.gas * 10) / 10, mw: Math.round(d.mw * 100) / 100 });
  }

  // Loads.
  const bf = 1 - d.mw / 65.5;
  d.hookload = 70 + (d.depth + env.waterDepthFt) * 0.0215 * bf - (onBottom ? d.wob : 0);
  d.torque = d.status === "stuck" ? 0 : onBottom ? (2 + d.wob * sec.hole * 0.012 + d.depth * 0.0009) * (1 + 1.6 * d.cuttings) : d.depth * 0.0005 * (1 + d.cuttings);

  if (d.status === "drilling" && d.depth >= sec.to - 0.01) {
    d.status = "section-td";
    d.rop = 0;
    if (d.section === SECTIONS.length - 1) pushEvent(s, "good", `TD reached at ${Math.round(mdOf(s)).toLocaleString("en-US")} ft MD. Run the production casing.`);
    else pushEvent(s, "good", `Section TD at ${Math.round(mdOf(s)).toLocaleString("en-US")} ft MD. Pull out and run ${sec.casing} casing.`);
    s.speed = 1;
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
  const rf = p.cumOil / env.stoiip;
  p.pr = pi0 - (pi0 - PAB) * Math.pow(Math.min(1, rf / RF_MAX), 0.85);
  const pb = pi0 * 0.62;
  p.wc = rf < 0.06 ? 0 : Math.min(0.94, Math.pow((rf - 0.06) / 0.27, 1.25));
  p.gor = p.pr >= pb ? 650 : 650 + (pb - p.pr) * 1.7;

  // Flowing bottom-hole pressure: wellhead + fluid column, or the ESP's intake pressure.
  const { grad, pwh, floor: pwfMin } = liftOf(s);
  const choke = p.choke / 100;
  p.dead = !p.esp && p.pr <= pwfMin + 40;
  let liquid = 0;
  if (!p.dead && choke > 0) {
    p.pwf = pwfMin + (p.pr - pwfMin) * Math.pow(1 - choke, 1.4);
    liquid = vogel((p.pi * p.pr) / 1.8, p.pwf, p.pr);
  } else {
    p.pwf = p.pr;
  }
  let oil = liquid * (1 - p.wc);
  p.constrained = false;
  if (oil > env.oilCap) {
    oil = env.oilCap;
    p.constrained = true;
  }
  if (oil / Math.max(0.05, 1 - p.wc) > env.liquidCap) {
    oil = env.liquidCap * (1 - p.wc);
    p.constrained = true;
  }
  const water = p.wc >= 1 ? 0 : (oil * p.wc) / (1 - p.wc);
  p.oil = oil;
  p.water = water;
  p.gas = (oil * p.gor) / 1e6;
  p.cumOil += oil * days;
  p.cumWater += water * days;
  p.cumGas += p.gas * days;
  p.peak = Math.max(p.peak, oil);
  p.revenueDay = oil * p.price;
  p.opexDay = oil * env.opexPerBbl + (p.esp ? 2500 : 0) + (water * 0.6);
  p.cumOpex += p.opexDay * days;
  p.cash += (p.revenueDay - p.opexDay) * days;
  p.thp = p.dead || choke <= 0 ? (p.dead ? 0 : Math.max(0, p.pr - grad * tvd)) : Math.max(60, pwh * (0.55 + 0.9 * (1 - choke)) * Math.min(1.4, liquid / 4000 + 0.6));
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
    pushEvent(s, "info", `Facility at capacity (${fmtK(env.oilCap)} bopd oil / ${fmtK(env.liquidCap)} blpd liquid).`);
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
const MARINE = new Set(["acquire", "tow", "legs", "hull", "cantilever", "moor", "ballast", "riser", "rigdown", "tree", "commission"]);
const LIFTS = new Set(["movein", "mast", "rigdown"]);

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
    const f = formationAt(d.depth);
    const pp = ppAt(d.depth);
    if (d.status === "shut-in") return "Read SIDPP once it stabilises: kill mud weight = MW + SIDPP ÷ (0.052 × TVD). Hold casing pressure below MAASP.";
    if (d.status === "stuck") return "Pack-offs come from poor hole cleaning. After freeing the pipe keep the annular velocity above the minimum.";
    if (d.flow < sec.minFlow) return `Flow is below the ${sec.minFlow} gpm needed to lift cuttings in ${sec.holeLabel} hole. The cuttings bed will build.`;
    if (f.id === "seal" || (d.depth > 6900 && d.depth < RESERVOIR.top))
      return d.mw < pp + 0.3
        ? "Transition zone: a falling d-exponent, rising background gas and a drilling break mean pore pressure is climbing. Weight up ahead of it."
        : "Overbalance is good. Watch the d-exponent trend on the mud log for any reversal.";
    if (d.depth > SECTIONS[1].to && d.mw < 11.4) return "The reservoir is overpressured (≈11.3 ppg). Get the mud weight up before you drill into it.";
    if (d.bitWear > 0.6) return "Worn bit: ROP is falling while MSE climbs. Compare the trip time to the time lost drilling slowly.";
    if (d.ecd > weakPoint(d) - 0.25) return "ECD is close to the shoe strength. Lower the flow or mud weight before you break the formation down.";
    if (d.mse > 0 && d.mse > 3 * 30) return "High MSE: energy is going into friction, not rock. Try less WOB or more RPM.";
    return "Push WOB and RPM for ROP, but keep flow above the cleaning minimum and the ECD inside the window.";
  }
  if (s.stage === "produce" && s.prod.online) {
    const p = s.prod;
    if (p.dead) return "Natural flow has stopped. Artificial lift (ESP) drops the flowing bottom-hole pressure so the well flows again.";
    if (p.constrained) return "The facility is full. Opening the choke further only depletes the reservoir without selling more oil.";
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
  const d = s.drill;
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
