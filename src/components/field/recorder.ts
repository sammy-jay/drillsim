/*
 * Rig recorder: the scrolling strip chart on the driller's screen. It samples the gauges from
 * the frame loop, so it keeps recording while another tab is open.
 */

import type { FieldState } from "@/lib/field/model";
import { gaugesOf } from "@/lib/field/ops";

export type Channel = "hookload" | "torque" | "spp" | "returns" | "pit" | "gas";
export type RecSample = { t: number } & Record<Channel, number>;

/** Seconds kept on the chart. */
export const REC_SPAN = 100;
const STEP = 0.2;

export class Recorder {
  samples: RecSample[] = [];
  /** Times of alarms, drawn as marks. */
  marks: number[] = [];
  private lastEvent = 0;

  clear() {
    this.samples = [];
    this.marks = [];
    this.lastEvent = 0;
  }

  sample(s: FieldState) {
    if (s.stage !== "drill" || s.paused) return;
    const t = s.clock;
    const last = this.samples[this.samples.length - 1];
    if (last && t < last.t) this.clear();
    if (last && t - last.t < STEP) return;
    const g = gaugesOf(s);
    this.samples.push({ t, hookload: g.hookload, torque: g.torque, spp: g.spp, returns: g.returns, pit: g.pit, gas: g.gas });
    const from = t - REC_SPAN;
    while (this.samples.length && this.samples[0].t < from) this.samples.shift();
    while (this.marks.length && this.marks[0] < from) this.marks.shift();
    const e = s.events[0];
    if (e && e.id > this.lastEvent) {
      if (this.lastEvent && e.kind === "alarm") this.marks.push(e.t ?? t);
      this.lastEvent = e.id;
    }
  }
}
