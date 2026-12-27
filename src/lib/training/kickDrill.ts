import {
  PIT_BASE,
  SECTIONS,
  STAGES,
  geoAt,
  initialState,
  killSheet,
  porePressure,
  ppAt,
  shutInPressures,
  sppAt,
  stageTasks,
  tvdAt,
  type FieldState,
} from "@/lib/field/model";

/*
 * Kick drill at the driller's console. The well, mud and influx come from the Field Life model:
 * pore pressure, the influx rate, the shut-in pressures and the kill sheet are the same functions
 * the campaign uses. The drill adds the console: rotation, hoisting, pumps, the BOP and the gauges.
 *
 * Practice for the real drill on the rig. It is not an accredited well-control course.
 */

/** Simulated seconds per real second, so a kick builds in a minute or two instead of ten. */
export const TIME_SCALE = 4;
/** Depth below the rotary table of the BOP elements on this land rig, ft. */
export const ANNULAR_FT = 20;
export const RAM_FT = 23.5;
export const JOINT_FT = 31;
/** Pit volume gain that sounds the PVT alarm, bbl. */
export const PVT_ALARM = 8;
/** Flow-out paddle alarm, % above flow in. */
export const FLOW_ALARM = 8;
/** Influx that ends the drill: gas would be at surface before the well is closed. */
export const FAIL_GAIN = 40;
const ANNULAR_CLOSE_S = 30;
const RAM_CLOSE_S = 8;
const BUILD_TAU_S = 45;
/** A flow check watches the returns for a minute. */
const FLOWCHECK_S = 60;

export type KickStep = "rotation" | "pickup" | "pumps" | "flowcheck" | "shutin" | "hcr" | "notify" | "record";

export const STEP_LABEL: Record<KickStep, string> = {
  rotation: "Stop the rotation",
  pickup: "Pick up off bottom and space out",
  pumps: "Stop the pumps",
  flowcheck: "Flow check",
  shutin: "Close the BOP",
  hcr: "Open the HCR valve (hard shut-in)",
  notify: "Tell the toolpusher and company man",
  record: "Record SIDPP, SICP and pit gain",
};
export const STEP_ORDER: KickStep[] = ["rotation", "pickup", "pumps", "flowcheck", "shutin", "hcr", "notify", "record"];

export type Fault = { text: string; pts: number };
export type LogLine = { t: number; text: string; tone: "info" | "good" | "warn" | "alarm" };

export type KickDrill = {
  /** Field Life state the physics run on (and the 3D scene draws). */
  s: FieldState;
  /** Simulated seconds since the drill began. */
  t: number;
  phase: "drilling" | "shut-in" | "done" | "failed";
  /** Depth where the bit enters the pressured lens, ft MD. */
  lensTop: number;
  lensKick: number;
  influxAt: number | null;
  alarmAt: number | null;
  firstAction: number | null;
  rpmCmd: number;
  flowCmd: number;
  /** Hoisting: +1 picking up, −1 slacking off, 0 brake set. */
  hoist: -1 | 0 | 1;
  /** Feet the bit has been picked up off bottom. */
  off: number;
  /** Feet drilled since the last connection (the stand going down). */
  stand: number;
  /** Zero point of the pit level the alarm compares against, bbl. */
  pitRef: number;
  steps: Partial<Record<KickStep, number>>;
  faults: Fault[];
  log: LogLine[];
  bop: { kind: "annular" | "ram"; start: number; done: number | null } | null;
  hcr: boolean;
  flowCheck: { start: number; result: number | null } | null;
  gainAtShut: number | null;
  /** Stabilised values, known once the well is shut in. */
  final: { sidpp: number; sicp: number; kmw: number; tvd: number; mw: number } | null;
  answer: { sidpp: number; sicp: number; kmw: number } | null;
  seed: number;
};

export type Gauges = {
  depth: number;
  bitDepth: number;
  rop: number;
  wob: number;
  rpm: number;
  torque: number;
  hookload: number;
  spp: number;
  spm: number;
  flowIn: number;
  /** Flow-out paddle, % of flow in (pumping), or the flow rate seen with the pumps off, gpm. */
  flowOutPct: number;
  flowOffGpm: number;
  pit: number;
  gain: number;
  gas: number;
  sidpp: number;
  sicp: number;
  mw: number;
  pvtAlarm: boolean;
  flowAlarm: boolean;
  /** Tool joints relative to the rotary table, ft (positive = below). */
  joints: number[];
};

function rng(seed: number) {
  let x = seed % 2147483647 || 7;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

/** A well drilling the 8½" hole above the reservoir, rig up and running. */
export function newKickDrill(seed = Math.floor(Math.random() * 1e9)): KickDrill {
  const r = rng(seed);
  const s = initialState("onshore");
  s.started = true;
  for (const st of STAGES) {
    if (st.id === "drill") break;
    for (const t of stageTasks(st.id, "onshore")) s.done[t.id] = true;
  }
  s.stage = "drill";
  s.view = { id: "rig", n: 1 };
  const d = s.drill;
  d.section = 2;
  d.casingSet = 2;
  const stand = 40 + Math.round(r() * 34);
  // Whole stands below the rotary plus the part of this one drilled down (the block height follows it).
  d.depth = 93 * Math.round((8380 + r() * 120) / 93) + stand;
  d.mw = d.mwTarget = 11.6;
  d.flow = 420;
  d.wob = 22;
  d.rpm = 120;
  d.status = "drilling";
  d.bitWear = 0.25;
  d.gas = 14;
  const k: KickDrill = {
    s,
    t: 0,
    phase: "drilling",
    lensTop: d.depth + 0.9 + r() * 1.6,
    lensKick: 0.7 + r() * 0.3,
    influxAt: null,
    alarmAt: null,
    firstAction: null,
    rpmCmd: d.rpm,
    flowCmd: d.flow,
    hoist: 0,
    off: 0,
    stand,
    pitRef: PIT_BASE,
    steps: {},
    faults: [],
    log: [],
    bop: null,
    hcr: false,
    flowCheck: null,
    gainAtShut: null,
    final: null,
    answer: null,
    seed,
  };
  note(k, "Drilling ahead in the 8½\" hole with 11.6 ppg mud. Watch the pits and the flow-out.", "info");
  return k;
}

function note(k: KickDrill, text: string, tone: LogLine["tone"] = "info") {
  k.log.unshift({ t: k.t, text, tone });
  if (k.log.length > 40) k.log.length = 40;
}

const fault = (k: KickDrill, text: string, pts: number) => {
  if (!k.faults.some((f) => f.text === text)) k.faults.push({ text, pts });
};

const shut = (k: KickDrill) => k.bop !== null && k.bop.done !== null && k.t >= k.bop.done;
/** How far the BOP has closed, 0..1. */
function closing(k: KickDrill) {
  if (!k.bop) return 0;
  if (k.bop.done !== null) return 1;
  return Math.min(1, (k.t - k.bop.start) / (k.bop.kind === "annular" ? ANNULAR_CLOSE_S : RAM_CLOSE_S));
}

/** Tool joint positions below the rotary for the current stand and pick-up, ft. */
export function jointsOf(k: KickDrill) {
  const base = k.stand - 3 - k.off;
  const out: number[] = [];
  const first = base - Math.ceil((base + 12) / JOINT_FT) * JOINT_FT;
  for (let z = first; z < 40; z += JOINT_FT) if (z > -12) out.push(Math.round(z * 10) / 10);
  return out;
}

/** The hydrostatic and friction pressures the influx pushes against, ppg equivalent. */
function apl(k: KickDrill, flow: number) {
  const d = k.s.drill;
  const sec = SECTIONS[d.section];
  const v = flow / (sec.hole * sec.hole * 2.45);
  return 0.07 * Math.pow(Math.max(0, v), 1.5) * Math.pow(Math.max(d.depth, 200) / 5000, 0.9);
}

function act(k: KickDrill) {
  if (k.firstAction === null) {
    k.firstAction = k.t;
    if (k.influxAt === null) note(k, "Acting before any sign of a kick: fine as a precaution, but nothing was flowing yet.", "warn");
  }
}

/* ------------------------------ console actions ------------------------------ */

export function stopRotation(k: KickDrill) {
  if (k.phase !== "drilling" || k.rpmCmd === 0) return;
  act(k);
  k.rpmCmd = 0;
  k.steps.rotation ??= k.t;
  note(k, "Top drive stopped.");
}

export function setHoist(k: KickDrill, dir: -1 | 0 | 1) {
  if (k.phase === "done" || k.phase === "failed") return;
  if (dir !== 0 && shut(k)) {
    note(k, "The BOP is closed on the pipe: keep the string still.", "warn");
    return;
  }
  if (dir === 1 && k.hoist !== 1) act(k);
  if (dir === 1 && k.rpmCmd > 0 && k.off < 0.5) fault(k, "Picked up while still rotating: stop the top drive first so the torque comes off the string.", 2);
  k.hoist = dir;
}

export function stopPumps(k: KickDrill) {
  if (k.phase !== "drilling" || k.flowCmd === 0) return;
  act(k);
  if (k.off < 1) fault(k, "Pumps stopped with the bit still on bottom: cuttings settle around the BHA and can pack off. Pick up first.", 4);
  k.flowCmd = 0;
  k.steps.pumps ??= k.t;
  note(k, "Pumps stopping.");
}

export function startFlowCheck(k: KickDrill) {
  if (k.phase !== "drilling" || k.flowCheck?.result === null) return;
  if (k.s.drill.flow > 20) {
    note(k, "Stop the pumps before a flow check: with the pumps on, the returns tell you nothing.", "warn");
    return;
  }
  act(k);
  k.flowCheck = { start: k.t, result: null };
  note(k, "Flow check: watching the flow line and the trip tank.");
}

export function closeBop(k: KickDrill, kind: "annular" | "ram") {
  if (k.phase !== "drilling" || k.bop) return;
  act(k);
  const d = k.s.drill;
  if (d.flow > 60) fault(k, "BOP closed with the pumps running: the pressure surge loads the casing shoe. Stop the pumps first.", 10);
  if (k.off < 3) fault(k, "Shut in with the bit on bottom: the string was not spaced out.", 5);
  if (k.rpmCmd > 0 || d.rpm > 5) fault(k, "BOP closed on a rotating string.", 5);
  const at = kind === "annular" ? ANNULAR_FT : RAM_FT;
  const tj = jointsOf(k).find((z) => Math.abs(z - at) < 1.5);
  if (tj !== undefined) {
    if (kind === "ram") {
      fault(k, "Pipe rams closed on a tool joint: rams seal on the pipe body only. The well was not shut in.", 15);
      note(k, "Rams could not seal on the tool joint. Open them, space out and close again.", "alarm");
      return;
    }
    fault(k, "Annular closed across a tool joint: it seals, but the element wears and stripping is harder. Space out first.", 6);
  }
  k.bop = { kind, start: k.t, done: null };
  k.steps.shutin ??= k.t;
  note(k, kind === "annular" ? "Closing the annular preventer (about 30 s)." : "Closing the upper pipe rams.");
}

export function openHcr(k: KickDrill) {
  if (k.hcr || k.phase === "done" || k.phase === "failed") return;
  act(k);
  if (!k.bop) fault(k, "HCR opened before the BOP was closed: in a hard shut-in the BOP closes first, against a closed choke.", 2);
  k.hcr = true;
  k.steps.hcr ??= k.t;
  note(k, "HCR valve open: casing pressure now reads on the choke panel.");
}

export function notify(k: KickDrill) {
  if (k.steps.notify !== undefined) return;
  act(k);
  k.steps.notify = k.t;
  note(k, "Toolpusher and company man called to the floor.");
}

/** Hand in the readings and the kill mud weight: the drill ends and is scored. */
export function record(k: KickDrill, a: { sidpp: number; sicp: number; kmw: number }) {
  if (k.phase !== "shut-in" || !k.final) return;
  k.answer = a;
  k.steps.record = k.t;
  if (k.t - (k.bop?.done ?? k.t) < BUILD_TAU_S * 2.5) fault(k, "Pressures recorded before they had stabilised: wait until the gauges stop rising.", 3);
  k.phase = "done";
  note(k, "Readings recorded. Drill complete.", "good");
}

/* ------------------------------ physics ------------------------------ */

export function tickKick(k: KickDrill, realDt: number) {
  if (k.phase === "done" || k.phase === "failed") return;
  const h = Math.min(0.25, realDt) * TIME_SCALE;
  k.t += h;
  const d = k.s.drill;
  const s = k.s;
  s.clock += realDt;
  // Top drive and pumps run down over a few seconds.
  d.rpm += Math.sign(k.rpmCmd - d.rpm) * Math.min(Math.abs(k.rpmCmd - d.rpm), 25 * h);
  d.flow += Math.sign(k.flowCmd - d.flow) * Math.min(Math.abs(k.flowCmd - d.flow), 45 * h);
  // Drawworks: about a foot a second, within the stand.
  if (k.hoist !== 0) {
    k.off = Math.max(0, Math.min(k.stand - 2, k.off + k.hoist * 1.1 * h));
    if (k.off >= k.stand - 2 && k.hoist === 1) {
      k.hoist = 0;
      note(k, "Block at the top of its travel for this stand.", "warn");
    }
  }
  if (k.off >= 5 && k.steps.pickup === undefined) k.steps.pickup = k.t;
  const onBottom = k.off < 0.05;
  const isShut = shut(k);

  // Drilling: a break in the sand (faster ROP) is the first sign.
  const inLens = d.depth >= k.lensTop;
  const rop = onBottom && d.rpm > 20 && d.flow > 250 ? (inLens ? 96 : 42) * (0.95 + 0.1 * Math.sin(k.t * 0.21)) : 0;
  d.rop = rop;
  if (rop > 0) {
    const step = (rop * h) / 3600;
    if (k.stand + step < 92) {
      d.depth += step;
      k.stand += step;
    }
  }
  if (inLens && d.lens === 0 && k.influxAt === null) {
    // The bit drills into a pressured sand lens.
    d.lens = Math.max(0.1, d.mw + apl(k, d.flow) + k.lensKick - ppAt(geoAt(d)));
    k.influxAt = k.t;
  }

  // Influx: the same rate the campaign uses for a pressured lens.
  const pumping = d.flow;
  d.ecd = d.mw + apl(k, pumping);
  const swab = k.hoist === 1 ? 0.12 : 0;
  const bhp = isShut ? Infinity : (pumping > 50 ? d.ecd : d.mw) - swab;
  const under = porePressure(d) - bhp;
  let q = 0;
  if (d.lens > 0 && under > 0) q = 34 * under * 2.5 * (1 - 0.85 * closing(k));
  d.influx += (q * h) / 3600;
  d.gainRate = q;
  const noise = 0.18 * Math.sin(k.t * 0.37) + 0.09 * Math.sin(k.t * 1.7 + 1);
  d.pit = PIT_BASE + d.influx + noise;
  d.flowOut = pumping > 0 ? 100 + ((q * 42) / 60 / Math.max(1, pumping)) * 100 : 0;
  d.spp = sppAt(s, pumping) * (1 - Math.min(0.08, d.influx * 0.003));
  d.wob = onBottom ? 22 : 0;
  const tvd = tvdAt(d);
  d.hookload = 70 + tvd * 0.0215 * (1 - d.mw / 65.5) - d.wob + (k.hoist === 1 ? 6 : 0);
  d.torque = onBottom && d.rpm > 5 ? 2 + d.wob * 8.5 * 0.012 + d.depth * 0.0009 : d.rpm > 5 ? d.depth * 0.0005 : 0;
  const gasGoal = 14 + (k.influxAt !== null && k.t - k.influxAt > 240 && pumping > 0 ? Math.min(140, (k.t - k.influxAt - 240) * 0.6) : 0);
  d.gas += (gasGoal - d.gas) * Math.min(1, h * 0.05);

  // Alarms.
  const gain = d.pit - k.pitRef;
  const flowAlarm = pumping > 100 && d.flowOut > 100 + FLOW_ALARM;
  if (k.alarmAt === null && (gain >= PVT_ALARM || flowAlarm)) {
    k.alarmAt = k.t;
    note(k, gain >= PVT_ALARM ? `PVT alarm: pit gain +${gain.toFixed(1)} bbl.` : "Flow-out alarm: returns above flow in.", "alarm");
  }
  d.kick = k.alarmAt !== null && !isShut;

  // Flow check result after a minute of watching.
  if (k.flowCheck && k.flowCheck.result === null && k.t - k.flowCheck.start >= FLOWCHECK_S) {
    const gpm = (q * 42) / 60;
    k.flowCheck.result = gpm;
    k.steps.flowcheck ??= k.t;
    note(k, gpm > 2 ? `Flow check positive: the well flows ${gpm.toFixed(0)} gpm with the pumps off. Shut in now.` : "Flow check negative: no flow with the pumps off.", gpm > 2 ? "alarm" : "good");
  }

  // The BOP closes; the pressures build up.
  if (k.bop && k.bop.done === null && closing(k) >= 1) {
    k.bop.done = k.t;
    k.gainAtShut = d.influx;
    d.status = "shut-in";
    shutInPressures(s);
    const ks = killSheet(s);
    k.final = { sidpp: d.sidpp, sicp: d.sicp, kmw: ks.kmw, tvd: ks.tvd, mw: d.mw };
    k.phase = "shut-in";
    note(k, `Well shut in. Pit gain ${d.influx.toFixed(1)} bbl. Let the pressures stabilise.`, "good");
  }
  if (!isShut && d.influx >= FAIL_GAIN) {
    k.phase = "failed";
    fault(k, `The influx reached ${FAIL_GAIN} bbl before the well was closed.`, 30);
    note(k, "Gas is coming to surface. The emergency shut-in has closed the well: the drill is over.", "alarm");
  }
}

/** Gauges as the driller sees them: the shut-in pressures build up after the BOP closes. */
export function gaugesOf(k: KickDrill): Gauges {
  const d = k.s.drill;
  const isShut = shut(k);
  const build = isShut && k.final ? 1 - Math.exp(-(k.t - (k.bop!.done ?? k.t)) / BUILD_TAU_S) : 0;
  const tremor = isShut ? Math.sin(k.t * 0.9) * 2 : 0;
  const spm = Math.round(d.flow / 4.2 / 2) * 2;
  const pumping = d.flow;
  return {
    depth: d.depth,
    bitDepth: d.depth - k.off,
    rop: d.rop,
    wob: d.wob,
    rpm: d.rpm,
    torque: d.torque,
    hookload: d.hookload,
    spp: isShut ? (k.final ? k.final.sidpp * build + tremor : 0) : d.spp,
    spm,
    flowIn: pumping,
    flowOutPct: d.flowOut,
    flowOffGpm: pumping < 20 && !isShut ? (d.gainRate * 42) / 60 : 0,
    pit: d.pit,
    gain: d.pit - k.pitRef,
    gas: d.gas,
    sidpp: isShut && k.final ? Math.max(0, k.final.sidpp * build + tremor) : 0,
    sicp: isShut && k.final && k.hcr ? Math.max(0, k.final.sicp * build + tremor) : 0,
    mw: d.mw,
    pvtAlarm: d.pit - k.pitRef >= PVT_ALARM && !isShut,
    flowAlarm: pumping > 100 && d.flowOut > 100 + FLOW_ALARM && !isShut,
    joints: jointsOf(k),
  };
}

/** The 3D scene's view of the drill: the block rises as the string is picked up. */
export function viewState(k: KickDrill): FieldState {
  const d = k.s.drill;
  return { ...k.s, drill: { ...d, depth: d.depth - k.off, status: "drilling", rpm: d.rpm, flow: d.flow } };
}

/* ------------------------------ scoring ------------------------------ */

export type KickScore = {
  total: number;
  passed: boolean;
  parts: { label: string; got: number; max: number; note: string }[];
  faults: Fault[];
  reactionSec: number | null;
  gain: number | null;
  beforeAlarm: boolean;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function scoreKick(k: KickDrill): KickScore {
  const parts: KickScore["parts"] = [];
  // Detection: time from the first influx to the first well-control action, in real seconds.
  const react = k.influxAt !== null && k.firstAction !== null ? Math.max(0, k.firstAction - k.influxAt) / TIME_SCALE : null;
  const det = react === null ? 0 : Math.round(clamp(25 * (1 - (react - 15) / 75), 0, 25));
  const beforeAlarm = k.firstAction !== null && (k.alarmAt === null || k.firstAction < k.alarmAt);
  parts.push({
    label: "Kick detection",
    got: det,
    max: 25,
    note: react === null ? "No reaction to the kick." : `Reacted ${Math.round(react)} s after the influx began${beforeAlarm ? ", before the alarm" : ", after the alarm"}.`,
  });
  // Pit gain at shut-in.
  const g = k.gainAtShut;
  const gp = g === null ? 0 : g <= 5 ? 30 : g <= 10 ? 30 - (g - 5) * 1.6 : g <= 20 ? 22 - (g - 10) * 1.4 : g <= FAIL_GAIN ? 8 - (g - 20) * 0.4 : 0;
  parts.push({ label: "Kick size", got: Math.round(clamp(gp, 0, 30)), max: 30, note: g === null ? "The well was not shut in." : `${g.toFixed(1)} bbl in the pits at shut-in (5 bbl or less is excellent).` });
  // Procedure.
  const st = k.steps;
  const order: [KickStep, KickStep, string, number][] = [
    ["rotation", "shutin", "Closed the BOP before stopping the rotation.", 3],
    ["pickup", "shutin", "Closed the BOP before picking up off bottom.", 4],
    ["pumps", "shutin", "Closed the BOP before stopping the pumps.", 4],
    ["shutin", "hcr", "", 0],
  ];
  for (const [a, b, text, pts] of order) if (text && st[b] !== undefined && (st[a] === undefined || st[a]! > st[b]!)) fault(k, text, pts);
  if (st.shutin !== undefined && st.flowcheck === undefined) fault(k, "No flow check before shutting in. Optional when the signs are clear, but it confirms the kick.", 2);
  if (k.phase !== "failed") {
    if (!k.hcr) fault(k, "HCR valve never opened: the casing pressure could not be read.", 4);
    if (st.notify === undefined) fault(k, "The toolpusher was not told.", 3);
  }
  const lost = k.faults.reduce((a, f) => a + f.pts, 0);
  const proc = k.phase === "failed" ? 0 : clamp(25 - lost, 0, 25);
  parts.push({ label: "Shut-in procedure", got: Math.round(proc), max: 25, note: k.faults.length ? `${k.faults.length} point${k.faults.length === 1 ? "" : "s"} to work on.` : "Textbook sequence." });
  // Readings and kill mud weight.
  let rd = 0;
  let rn = "No readings recorded.";
  if (k.answer && k.final) {
    const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= Math.max(tol, Math.abs(b) * 0.06);
    const p1 = near(k.answer.sidpp, k.final.sidpp, 25) ? 5 : 0;
    const p2 = near(k.answer.sicp, k.final.sicp, 25) ? 5 : 0;
    const dk = Math.abs(k.answer.kmw - k.final.kmw);
    const p3 = dk <= 0.1 ? 10 : dk <= 0.25 ? 5 : 0;
    rd = p1 + p2 + p3;
    rn = `SIDPP ${Math.round(k.final.sidpp)} psi, SICP ${Math.round(k.final.sicp)} psi, kill mud ${k.final.kmw.toFixed(1)} ppg. You gave ${Math.round(k.answer.sidpp)}, ${Math.round(k.answer.sicp)}, ${k.answer.kmw.toFixed(1)}.`;
  }
  parts.push({ label: "Readings & kill mud", got: rd, max: 20, note: rn });
  const total = parts.reduce((a, p) => a + p.got, 0);
  return { total, passed: total >= 70 && k.phase === "done", parts, faults: k.faults, reactionSec: react, gain: g, beforeAlarm };
}

/** Kill mud weight from the shut-in drill-pipe pressure: KMW = MW + SIDPP ÷ (0.052 × TVD). */
export const kmwFrom = (mw: number, sidpp: number, tvd: number) => mw + sidpp / (0.052 * tvd);
