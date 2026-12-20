/*
 * What the string is doing right now. The 3D scene, the driller's gauges and the sound mix
 * all read the same answer, so a jar blow shows, sounds and kicks the needle together.
 */

import { ENVS, kickoff, porePressure, progressOf, sppAt, tvdAt, type FieldState } from "./model";

export type ToolRun = {
  kind: "overshot" | "washover" | "mill" | "magnet" | "basket" | "bare";
  md: number;
  work: number;
  /** The fish or junk is coming out with the tool. */
  carry: boolean;
};

export type StringOps = {
  /** MD of the lowest point of the string. */
  bitDepth: number;
  run: ToolRun | null;
  fish: { kind: "string" | "junk"; top: number; base: number } | null;
  tripping: boolean;
  /** 0..1: the jars are firing. */
  jar: number;
};

const seg = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const smooth = (t: number) => t * t * (3 - 2 * t);

export function stringOps(s: FieldState): StringOps {
  const d = s.drill;
  const id = s.task?.id ?? "";
  const p = id ? progressOf(s, id) : 0;
  const fish = d.fish ? { kind: d.fish.kind, top: d.fish.top, base: d.fish.base } : null;
  const rest = fish ? (fish.kind === "string" ? fish.top - 6 : d.depth - 8) : d.depth;
  const o: StringOps = { bitDepth: rest, run: null, fish, tripping: false, jar: 0 };
  if (id === "trip" || id === "washout") {
    o.bitDepth = d.depth * Math.abs(1 - 2 * p);
    o.tripping = true;
  } else if (id === "free" || id === "pill") {
    o.jar = id === "free" ? 1 : seg(p, 0.6, 0.65);
  } else if (fish && (id === "overshot" || id === "washover" || id === "dress" || id === "magnet" || id === "basket" || id === "millup" || id === "sidetrack" || id === "window")) {
    const side = id === "sidetrack" || id === "window";
    const goal = side ? kickoff(s).ko : fish.kind === "string" ? fish.top - 4 : d.depth - 5;
    const out = seg(p, 0, 0.14);
    const down = seg(p, 0.16, 0.4);
    const work = seg(p, 0.4, side ? 0.95 : 0.7);
    const up = side ? 0 : seg(p, 0.72, 1);
    o.tripping = p < 0.4 || (p > 0.72 && !side);
    if (p < 0.15) {
      o.bitDepth = rest * (1 - smooth(out));
      return o;
    }
    const ok = s.task?.ok !== false;
    let md = goal * smooth(down) * (1 - smooth(up));
    if (work > 0 && up === 0) {
      if (id === "washover") md += Math.min(160, fish.base - fish.top) * work;
      if (id === "window") md += 26 * work;
      if (id === "millup") md += 3 * work;
    }
    const kind = id === "washover" ? "washover" : id === "dress" || id === "millup" || id === "window" ? "mill" : side ? "bare" : (id as "overshot" | "magnet" | "basket");
    o.run = { kind, md: Math.max(1, md), work: up > 0 ? 0 : work, carry: up > 0 && ok && (id === "overshot" || id === "magnet" || id === "basket") };
    o.bitDepth = o.run.md;
    o.jar = id === "overshot" && work > 0.15 && up === 0 ? 1 : 0;
    if (id === "millup" && ok && p > 0.62) o.fish = null;
  }
  return o;
}

/** Seconds between jar blows. */
export const JAR_PERIOD = 1.7;

/** Kick of the string at each jar blow, 0..1. */
export function jarBlow(clock: number) {
  const k = (clock % JAR_PERIOD) / JAR_PERIOD;
  return k < 0.82 ? 0 : Math.sin(((k - 0.82) / 0.18) * Math.PI);
}

export type Gauges = {
  bitDepth: number;
  hookload: number;
  wob: number;
  torque: number;
  rpm: number;
  spp: number;
  flow: number;
  /** Return flow, %. */
  returns: number;
  pit: number;
  gas: number;
  rop: number;
};

/** Instrument readings for this instant, including while a trip, a fishing run or a casing job is under way. */
export function gaugesOf(s: FieldState, o: StringOps = stringOps(s)): Gauges {
  const d = s.drill;
  const id = s.task?.id ?? "";
  const p = id ? progressOf(s, id) : 0;
  const drilling = d.status === "drilling" && !s.task;
  const pumping = d.status === "shut-in" || d.status === "done" ? 0 : d.flow;
  const g: Gauges = {
    bitDepth: o.bitDepth,
    hookload: d.hookload,
    wob: drilling ? d.wob : 0,
    torque: d.torque,
    rpm: d.status === "stuck" || d.status === "shut-in" || d.status === "done" || d.status === "section-td" ? 0 : d.rpm,
    spp: d.status === "shut-in" ? d.sidpp : pumping > 0 ? d.spp : 0,
    flow: pumping,
    returns: d.flowOut,
    pit: d.pit,
    gas: d.gas,
    rop: d.rop,
  };
  const t = s.clock;
  const bf = 1 - d.mw / 65.5;
  const weightAt = (md: number) => 70 + (Math.min(tvdAt(d, md), md) + (md > 40 ? ENVS[s.env].waterDepthFt : 0)) * 0.0215 * bf;
  if (s.task) {
    g.rop = 0;
    if (o.tripping || o.run) {
      g.hookload = weightAt(o.bitDepth);
      g.torque = 0;
      g.rpm = 0;
      g.flow = 0;
      g.spp = 0;
      g.returns = 0;
      // The weight goes on and off the hook as each stand is set in the slips.
      if (o.tripping) g.hookload = Math.sin(t * 5) > 0.72 ? 70 : g.hookload * (1 + 0.04 * Math.sin(t * 9));
      const r = o.run;
      if (r && r.work > 0 && r.work < 1) {
        g.flow = r.kind === "overshot" ? 150 : 350;
        g.spp = sppAt(s, g.flow);
        g.returns = 100;
        if (r.kind === "mill" || r.kind === "washover" || r.kind === "basket" || id === "sidetrack") {
          const grab = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 2.1);
          g.rpm = r.kind === "mill" ? 90 : 60;
          g.wob = 8 + 4 * grab;
          g.torque = 5 + 7 * grab + o.bitDepth * 0.0006;
          g.hookload -= g.wob;
        }
      }
      if (r?.carry && d.fish?.kind === "string") g.hookload += Math.min(60, (d.fish.base - d.fish.top) * 0.09 * bf);
    }
    if (o.jar > 0) {
      // Pull to the jar's trip load, hold while the oil meters, then the blow.
      const k = (t % JAR_PERIOD) / JAR_PERIOD;
      g.hookload += k < 0.82 ? 95 * smooth(Math.min(1, k / 0.45)) : -35 * (1 - (k - 0.82) / 0.18);
      g.rpm = 0;
      g.torque = 0;
    }
    if (id === "kill") {
      g.flow = 250;
      const k = d.kill;
      if (k) g.spp = p < 0.45 ? k.icp + (k.fcp - k.icp) * (p / 0.45) : k.fcp;
      g.returns = 100;
      g.rpm = 0;
      g.torque = 0;
    } else if (id.startsWith("case-")) {
      const run = seg(p, 0.05, 0.6);
      const cem = p > 0.65 && p < 0.95;
      g.hookload = 70 + tvdAt(d, d.depth * run) * 0.034 * bf;
      g.flow = cem ? 420 : 0;
      g.spp = cem ? 900 + 900 * seg(p, 0.65, 0.95) : 0;
      g.returns = cem ? 98 : 0;
      g.rpm = 0;
      g.torque = 0;
    } else if (id === "lcm" || id === "pill") {
      if (o.jar === 0) {
        g.flow = 220;
        g.spp = sppAt(s, 220);
        g.returns = id === "lcm" ? 70 + 30 * p : 100;
      }
      g.rpm = 0;
    }
  }
  if (drilling) {
    // Bit bounce and formation noise; junk and a dull bit make it rougher.
    const n = Math.sin(t * 11.3) * 0.5 + Math.sin(t * 23.7) * 0.3 + Math.sin(t * 5.1) * 0.2;
    const rough = 0.02 + 0.05 * Math.max(0, d.bitWear - 0.5);
    g.torque *= 1 + n * rough * 2.2;
    g.wob *= 1 + n * rough * 1.4;
    g.hookload -= n * d.wob * rough;
  }
  if (d.status === "fish" && d.fish?.kind === "junk" && !s.task && d.rpm > 0) g.torque *= 1 + 0.5 * Math.sin(t * 13) * Math.sin(t * 3.7);
  return g;
}

/** Pressure difference holding the string against the wall, psi. */
export function overbalanceOf(s: FieldState) {
  const d = s.drill;
  return (d.mw - porePressure(d)) * 0.052 * (tvdAt(d) + ENVS[s.env].waterDepthFt);
}

/** What the crew is doing at this point of an operation, in a few words. */
export function phaseOf(s: FieldState): string | null {
  const id = s.task?.id;
  if (!id) return null;
  const p = progressOf(s, id);
  if (id === "trip" || id === "washout") return p < 0.5 ? "Pulling out of the hole, racking stands" : "Running back in";
  if (id === "free") return "Jarring and working the string";
  if (id === "pill") return p < 0.3 ? "Pumping the pill into place" : p < 0.62 ? "Soaking" : "Jarring on the softened cake";
  if (id === "backoff") return p < 0.4 ? "Running the free-point tool" : p < 0.6 ? "Firing the string shot" : "Pulling the free pipe out";
  if (id.startsWith("case-")) return p < 0.62 ? "Running casing joint by joint" : p < 0.95 ? "Pumping cement" : "Waiting on cement";
  if (id === "kill") return p < 0.45 ? "Kill mud going down to the bit" : "Circulating the influx out through the choke";
  const o = stringOps(s);
  if (!o.run) return s.drill.fish ? "Pulling out to pick up the fishing tools" : null;
  if (p < 0.4) return id === "sidetrack" || id === "window" ? "Setting the plug and running in" : "Running the tool in";
  if (p < 0.72 || id === "sidetrack" || id === "window")
    return {
      overshot: "Over the fish: jarring up",
      washover: "Washing over the fish",
      dress: "Milling the fish top square",
      magnet: "Sweeping bottom with the magnet",
      basket: "Reverse-circulating junk into the basket",
      millup: "Grinding the junk up",
      sidetrack: "Kicking off the side of the plug",
      window: "Milling through the casing",
    }[id as "overshot"];
  return o.run.carry ? "Extra weight on the hook: bringing it home" : "Pulling out to check the tool";
}
