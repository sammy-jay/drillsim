/*
 * Procedural soundscape for Field Life: no audio files, everything is synthesised with
 * Web Audio from noise and oscillators and driven by the simulation state every frame.
 *
 *   world bus (muffled underground / underwater) — ambience, rig machinery, plant, flare
 *   ui bus (always clear)                       — alarms, chimes, clicks
 */

import { PUMP_GPS, facilityOf, formationAt, geoAt, progressOf, type FieldEvent, type FieldState, type Weather } from "@/lib/field/model";
import { JAR_PERIOD, gaugesOf, stringOps } from "@/lib/field/ops";

export type { Weather };
/** How close the camera is to the sound sources (0..1) and where it is. */
export type Listen = { rig: number; fac: number; under: boolean; deep: boolean; heli: number };

type Loop = { gain: GainNode; freq?: AudioParam[]; filter?: BiquadFilterNode };

const TC = 0.12;

export class FieldAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private world!: GainNode;
  private muffle!: BiquadFilterNode;
  private ui!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private loops = new Map<string, Loop>();
  private volume = 0.7;
  private muted = false;
  private t = 0;
  private pumpAcc = 0;
  private clankAcc = 0;
  private birdAcc = 3;
  private gunAcc = 0;
  private chirpAcc = 0;
  private alarmAcc = 0;
  private rotorAcc = 0;
  private lastJar = 0;
  private lastTask: { id: string; p: number } | null = null;
  private seen = 0;

  get ready() {
    return this.ctx !== null;
  }

  /** Create or resume the audio context. Must run inside a user gesture. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.build();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  suspend(on: boolean) {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  setVolume(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : volume * volume, this.ctx.currentTime, 0.05);
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
    this.loops.clear();
  }

  /* ---------------------------- graph ---------------------------- */

  private build() {
    const c = this.ctx!;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume * this.volume;
    this.master.connect(comp);
    this.muffle = c.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 18000;
    this.muffle.connect(this.master);
    this.world = c.createGain();
    this.world.connect(this.muffle);
    this.ui = c.createGain();
    this.ui.gain.value = 0.8;
    this.ui.connect(this.master);

    const len = c.sampleRate * 2;
    this.white = c.createBuffer(1, len, c.sampleRate);
    this.brown = c.createBuffer(1, len, c.sampleRate);
    const w = this.white.getChannelData(0);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02;
      b[i] = last * 3.5;
    }

    // Ambience.
    this.noiseLoop("wind", this.brown, "lowpass", 420, 0.7);
    this.noiseLoop("sea", this.brown, "lowpass", 650, 0.6);
    this.noiseLoop("rain", this.white, "highpass", 1400, 0.5);
    this.noiseLoop("deepHum", this.brown, "lowpass", 140, 0.8);
    this.oscLoop("crickets", [["sine", 4600]], null);

    // Rig machinery.
    this.oscLoop("diesel", [["sawtooth", 46], ["sawtooth", 69.5], ["square", 23]], ["lowpass", 240]);
    this.oscLoop("topdrive", [["sawtooth", 90], ["sine", 540]], ["bandpass", 420]);
    this.noiseLoop("grind", this.white, "bandpass", 1500, 1.6);
    this.oscLoop("winch", [["sawtooth", 70], ["sawtooth", 105]], ["lowpass", 600]);
    this.oscLoop("strain", [["sawtooth", 38]], ["lowpass", 180]);

    // Process plant and flare.
    this.oscLoop("plant", [["sine", 60], ["sine", 120], ["triangle", 180]], null);
    this.noiseLoop("flare", this.brown, "lowpass", 760, 0.6);
    this.noiseLoop("crackle", this.white, "bandpass", 3200, 2);

    // Seismic.
    this.oscLoop("vibe", [["sine", 10], ["triangle", 20]], null);

    // Alarm (on the ui bus).
    this.oscLoop("alarm", [["square", 900]], ["lowpass", 2600], this.ui);
  }

  private noiseLoop(name: string, buf: AudioBuffer, type: BiquadFilterType, freq: number, q: number, out: AudioNode = this.world) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0;
    src.start(0, Math.random() * 1.5);
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(out);
    this.loops.set(name, { gain: g, filter: f });
  }

  private oscLoop(name: string, oscs: [OscillatorType, number][], filter: [BiquadFilterType, number] | null, out: AudioNode = this.world) {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.value = 0;
    let node: AudioNode = g;
    let f: BiquadFilterNode | undefined;
    if (filter) {
      f = c.createBiquadFilter();
      f.type = filter[0];
      f.frequency.value = filter[1];
      f.Q.value = filter[0] === "bandpass" ? 3 : 0.7;
      f.connect(g);
      node = f;
    }
    g.connect(out);
    const freq: AudioParam[] = [];
    oscs.forEach(([type, hz], i) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz;
      const og = c.createGain();
      og.gain.value = i === 0 ? 1 : 0.5;
      o.connect(og).connect(node);
      o.start();
      freq.push(o.frequency);
    });
    this.loops.set(name, { gain: g, freq, filter: f });
  }

  private set(name: string, level: number, tc = TC) {
    const l = this.loops.get(name);
    if (l && this.ctx) l.gain.gain.setTargetAtTime(Math.max(0, level), this.ctx.currentTime, tc);
  }

  private hz(name: string, values: number[], tc = TC) {
    const l = this.loops.get(name);
    if (!l?.freq || !this.ctx) return;
    values.forEach((v, i) => l.freq![i]?.setTargetAtTime(v, this.ctx!.currentTime, tc));
  }

  /* ---------------------------- one-shots ---------------------------- */

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; to?: number; out?: AudioNode; attack?: number } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + (opts.at ?? 0);
    const o = c.createOscillator();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    const g = c.createGain();
    const peak = opts.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(opts.out ?? this.ui);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private burst(dur: number, opts: { freq: number; type?: BiquadFilterType; gain?: number; at?: number; brown?: boolean; out?: AudioNode; to?: number }) {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + (opts.at ?? 0);
    const src = c.createBufferSource();
    src.buffer = opts.brown ? this.brown : this.white;
    const f = c.createBiquadFilter();
    f.type = opts.type ?? "lowpass";
    f.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(opts.gain ?? 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(opts.out ?? this.world);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
  }

  /** A boot on steel grating (metal) or on the gravel pad. */
  step(metal: boolean) {
    const k = 0.85 + Math.random() * 0.3;
    if (metal) {
      this.burst(0.07, { freq: 2600 * k, type: "bandpass", gain: 0.05, out: this.world });
      this.tone(190 * k, 0.09, { type: "triangle", gain: 0.03, out: this.world });
    } else this.burst(0.12, { freq: 900 * k, type: "lowpass", gain: 0.07, brown: true, out: this.world });
  }

  /** Two-tone well-control alarm on the driller's console. */
  klaxon() {
    this.tone(880, 0.32, { type: "square", gain: 0.045, out: this.ui });
    this.tone(660, 0.32, { type: "square", gain: 0.045, at: 0.36, out: this.ui });
  }

  click() {
    this.tone(1900, 0.035, { gain: 0.07, type: "triangle" });
  }

  chime() {
    this.tone(659, 0.5, { gain: 0.12 });
    this.tone(988, 0.7, { gain: 0.1, at: 0.11 });
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i === 3 ? 1.3 : 0.45, { type: "triangle", gain: 0.14, at: i * 0.13 }));
    this.tone(262, 1.6, { type: "sine", gain: 0.1, at: 0.39 });
  }

  warn() {
    this.tone(700, 0.16, { type: "square", gain: 0.05 });
    this.tone(700, 0.16, { type: "square", gain: 0.05, at: 0.22 });
  }

  cash() {
    this.tone(1568, 0.25, { gain: 0.1 });
    this.tone(2093, 0.5, { gain: 0.1, at: 0.09 });
    this.burst(0.35, { freq: 7000, type: "highpass", gain: 0.06, at: 0.05, out: this.ui });
  }

  horn(offshore: boolean) {
    if (offshore) {
      this.tone(98, 2, { type: "sawtooth", gain: 0.12, attack: 0.15, out: this.world });
      this.tone(147, 2, { type: "sawtooth", gain: 0.06, attack: 0.15, out: this.world });
    } else {
      this.tone(330, 0.35, { type: "sawtooth", gain: 0.05, out: this.world });
      this.tone(415, 0.35, { type: "sawtooth", gain: 0.05, out: this.world });
    }
  }

  bang(at = 0) {
    this.burst(0.9, { freq: 900, to: 80, gain: 0.7, at });
    this.tone(70, 0.6, { gain: 0.5, to: 30, at, out: this.world });
  }

  thunder(delay: number) {
    this.burst(0.25, { freq: 3000, to: 400, gain: 0.25, at: delay, out: this.world });
    this.burst(3.2 + Math.random() * 1.5, { freq: 420, to: 60, gain: 0.55, at: delay + 0.08, brown: true, out: this.world });
  }

  private clank(gain: number) {
    const base = 380 + Math.random() * 260;
    [1, 2.31, 3.77].forEach((r, i) => this.tone(base * r, 0.25 + Math.random() * 0.3, { gain: (gain * 0.12) / (i + 1), type: "triangle", out: this.world }));
  }

  /** Heavy steel: a tool joint ringing. */
  private clang(gain: number, at = 0) {
    const base = 190 + Math.random() * 50;
    [1, 2.76, 5.4, 8.9].forEach((k, i) => this.tone(base * k, 1.1 / (i * 0.5 + 1), { gain: (gain * 0.2) / (i + 1), type: i ? "sine" : "triangle", at, out: this.world }));
    this.burst(0.06, { freq: 3800, gain: gain * 0.2, at });
  }

  private thump(gain: number) {
    this.tone(62, 0.14, { gain: gain * 0.5, to: 38, out: this.world });
    this.burst(0.08, { freq: 320, gain: gain * 0.25, brown: true });
  }

  private bird() {
    const n = 2 + Math.floor(Math.random() * 4);
    const f = 2600 + Math.random() * 1600;
    for (let i = 0; i < n; i++) this.tone(f, 0.08, { gain: 0.025, to: f * (1.2 + Math.random() * 0.3), at: i * 0.11, out: this.world });
  }

  private gull() {
    for (let i = 0; i < 3; i++) this.tone(1500 - i * 60, 0.28, { gain: 0.025, to: 900, at: i * 0.32, type: "triangle", out: this.world });
  }

  /** Sound for a new mission-log entry. */
  event(e: FieldEvent, offshore: boolean) {
    if (!this.ctx || e.id <= this.seen) return;
    this.seen = e.id;
    switch (e.tag) {
      case "discovery":
      case "first-oil":
      case "end":
      case "td":
        return this.fanfare();
      case "payback":
      case "million":
        return this.cash();
      case "offload":
      case "spud":
        return this.horn(offshore);
      case "kick":
      case "incident":
        return this.tone(1200, 0.5, { type: "square", gain: 0.08, to: 600 });
      case "twistoff":
        // The string whips, then the tool joint rings.
        this.bang();
        this.clang(0.9);
        return this.warn();
      case "junk":
        for (let i = 0; i < 5; i++) this.clang(0.5 - i * 0.07, 0.13 * i + Math.random() * 0.05);
        return this.warn();
      case "stuck":
        this.tone(95, 1.3, { type: "sawtooth", gain: 0.16, to: 42, out: this.world, attack: 0.05 });
        return this.warn();
      case "fished":
        this.clang(0.5);
        return this.fanfare();
      case "miss":
        this.tone(392, 0.25, { gain: 0.1 });
        return this.tone(294, 0.5, { gain: 0.1, at: 0.2 });
    }
    if (e.kind === "good") this.chime();
    else if (e.kind === "warn") this.warn();
    else if (e.kind === "alarm") this.warn();
    else this.tone(880, 0.12, { gain: 0.05 });
  }

  /** Skip sounds for events that already existed (after loading a save). */
  markSeen(id: number) {
    this.seen = Math.max(this.seen, id);
  }

  /* ---------------------------- per-frame mix ---------------------------- */

  update(s: FieldState, dt: number, listen: Listen, night: number, weather: Weather) {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.t += dt;
    const t = this.t;
    const c = this.ctx;
    const env = s.env;
    const offshore = env !== "onshore";
    const d = s.drill;
    const p = (id: string) => progressOf(s, id);
    const task = s.task?.id ?? null;
    const running = s.started && !s.paused;

    // Buses: muffled underground and underwater, ducked while paused or on the intro.
    const cut = listen.under ? 420 : listen.deep ? 1100 : 18000;
    this.muffle.frequency.setTargetAtTime(cut, c.currentTime, 0.25);
    this.world.gain.setTargetAtTime(!s.started ? 0.55 : s.paused ? 0.45 : 1, c.currentTime, 0.3);

    // Ambience.
    const storm = weather === "storm" ? 1 : 0;
    const rain = weather === "rain" ? 0.6 : storm;
    const gust = 0.7 + 0.3 * Math.sin(t * 0.21) * Math.sin(t * 0.07 + 1);
    this.set("wind", (offshore ? 0.06 : 0.09) * gust + storm * 0.3 * gust, 0.4);
    this.set("sea", offshore ? (0.14 + storm * 0.2) * (0.55 + 0.45 * Math.pow(Math.sin(t * 0.45), 2)) : 0, 0.3);
    this.set("rain", rain * 0.14, 0.6);
    this.set("deepHum", listen.under ? 0.22 : 0, 0.5);
    const lr = this.loops.get("rain");
    lr?.filter?.frequency.setTargetAtTime(listen.under ? 300 : 1400, c.currentTime, 0.3);

    // Crickets at night onshore, birds and gulls by day.
    this.chirpAcc += dt;
    const chirpOn = this.chirpAcc % 0.9 < 0.32 && Math.floor(this.chirpAcc * 30) % 2 === 0;
    this.set("crickets", !offshore && night > 0.5 && !rain ? (chirpOn ? 0.012 : 0) : 0, 0.01);
    if (night < 0.5 && !rain && s.started) {
      this.birdAcc -= dt;
      if (this.birdAcc <= 0) {
        this.birdAcc = 4 + Math.random() * 9;
        if (offshore) this.gull();
        else this.bird();
      }
    }

    // Rig on location?
    const rigArrived = offshore ? p("tow") > 0.85 : p("movein") > 0.35;
    const rigGone = s.done.rigdown || (task === "rigdown" && p("rigdown") > 0.7);
    const rigOn = rigArrived && !rigGone && s.stage !== "survey" && s.stage !== "plan";
    const near = 0.18 + 0.82 * listen.rig;
    const drillStage = s.stage === "drill";
    const ops = stringOps(s);
    const g = gaugesOf(s, ops);
    const rotating = drillStage && running ? g.rpm : 0;
    const drilling = drillStage && !s.task && d.status === "drilling" && d.rop > 0 && running;
    const milling = running && ops.run && ops.run.work > 0 && ops.run.work < 1 && ops.run.kind !== "overshot" && ops.run.kind !== "magnet" ? ops.run : null;
    const load = drilling ? 0.6 + (d.wob / 50) * 0.4 : rotating ? 0.3 : 0.1;

    const towing = task === "tow";
    this.set("diesel", rigOn || towing ? (0.05 + 0.06 * load) * near * (towing ? 1.5 : 1) : 0, 0.4);
    this.hz("diesel", [46 * (1 + 0.1 * load), 69.5 * (1 + 0.1 * load), 23 * (1 + 0.1 * load)], 0.5);

    this.set("topdrive", rotating ? 0.035 * near * (0.4 + rotating / 200) : 0);
    this.hz("topdrive", [40 + rotating * 0.75, 300 + rotating * 3.2]);
    const hard = drilling ? formationAt(geoAt(d)).drill : 1;
    // Carbide on steel screams higher than a bit in rock, and chatters.
    const steel = milling?.kind === "mill";
    const chatter = 0.55 + 0.45 * Math.sin(t * 31) * Math.sin(t * 7.3);
    this.set("grind", drilling ? 0.09 * near * (0.3 + d.wob / 50) * (listen.deep ? 1.6 : 1) : milling ? (steel ? 0.13 : 0.08) * Math.max(near, listen.deep ? 1 : 0) * chatter : 0, milling ? 0.03 : TC);
    const lg = this.loops.get("grind");
    lg?.filter?.frequency.setTargetAtTime(steel ? 2900 : 800 + 1400 / Math.max(0.4, hard), c.currentTime, 0.2);

    // Jars: a hammer blow deep in the hole, felt on the floor.
    if (ops.jar > 0.5 && running) {
      const n = Math.floor(s.clock / JAR_PERIOD + 0.18);
      if (n !== this.lastJar) {
        if (this.lastJar) {
          this.thump(1.1 * near + (listen.deep ? 0.5 : 0));
          this.clang(0.45 * near + (listen.deep ? 0.35 : 0));
        }
        this.lastJar = n;
      }
    } else this.lastJar = 0;
    this.set("strain", d.status === "stuck" && drillStage && running ? 0.09 * near * (0.6 + 0.4 * Math.sin(t * 3)) : 0);

    // Winches, jacks and drawworks during the heavy lifts and trips.
    const lifts: Record<string, number> = { mast: 1, hull: 0.9, legs: 0.8, riser: 0.7, moor: 0.6, cantilever: 0.6, trip: 0.8, logs: 0.4, tubing: 0.6, rigdown: 0.6, movein: 0.4, skid: 0.9, backoff: 0.5 };
    const liftK = task && running ? (lifts[task] ?? (task.startsWith("case-") ? 0.6 : ops.tripping ? 0.8 : 0)) : 0;
    const lp = task ? p(task) : 0;
    this.set("winch", liftK * 0.06 * near * (0.7 + 0.3 * Math.sin(t * 1.7)), 0.25);
    this.hz("winch", [55 + lp * 45 + Math.sin(t * 0.8) * 4, 82 + lp * 60]);

    // Mud pumps: one pressure pulse per stroke.
    const pumpGpm = drillStage ? g.flow : task === "condition" ? 600 : 0;
    if (running && rigOn && pumpGpm > 0) {
      this.pumpAcc += dt * (pumpGpm / PUMP_GPS / 60);
      if (this.pumpAcc >= 1) {
        this.pumpAcc %= 1;
        this.thump(0.22 * near * (listen.deep ? 1.3 : 1));
      }
    }

    // Pipe handling clanks.
    const handling = running && (ops.tripping || task?.startsWith("case-") || task === "movein" || task === "tubing" || task === "rigdown" || (drilling && d.depth % 93 < 1.2));
    if (handling) {
      this.clankAcc -= dt;
      if (this.clankAcc <= 0) {
        this.clankAcc = 0.6 + Math.random() * 1.3;
        this.clank(near);
      }
    }

    // Conductor: pile-driver blows.
    if (task === "conductor" && running) {
      this.gunAcc += dt;
      if (this.gunAcc > 0.75) {
        this.gunAcc = 0;
        this.thump(0.9);
        this.clank(0.8);
      }
    }

    // Seismic acquisition: vibroseis sweeps onshore, air guns offshore.
    const acquiring = task === "acquire" && running;
    if (acquiring && !offshore) {
      const ph = (t % 7) / 5;
      const sweep = ph < 1 ? ph : 0;
      this.set("vibe", sweep > 0 ? 0.16 : 0, 0.08);
      this.hz("vibe", [8 + sweep * 92, 16 + sweep * 184], 0.05);
    } else this.set("vibe", 0);
    if (acquiring && offshore) {
      this.gunAcc += dt;
      if (this.gunAcc > 2.6) {
        this.gunAcc = 0;
        this.burst(1.4, { freq: 260, to: 50, gain: 0.5, brown: true });
        this.tone(42, 1.1, { gain: 0.35, to: 26, out: this.world });
      }
    }

    // Helicopter rotor slap.
    if (listen.heli > 0.02 && !listen.under) {
      this.rotorAcc += dt * 5.4;
      if (this.rotorAcc >= 1) {
        this.rotorAcc %= 1;
        const g = 0.35 * listen.heli * listen.heli;
        this.burst(0.09, { freq: 260, gain: g, brown: true });
        this.tone(48, 0.08, { gain: g * 0.5, out: this.world });
      }
    }

    // Perforating guns fire in a ripple.
    if (task === "perforate") {
      const prev = this.lastTask?.id === task ? this.lastTask.p : 0;
      for (const th of [0.42, 0.5, 0.56, 0.6]) if (prev < th && lp >= th) this.bang(Math.random() * 0.05);
    }
    this.lastTask = task ? { id: task, p: lp } : null;

    // Production plant, flare and well-test burner.
    const producing = s.stage === "produce" && s.prod.online && running;
    const facNear = 0.15 + 0.85 * listen.fac;
    this.set("plant", producing ? 0.04 * facNear * (0.6 + Math.min(1, s.prod.oil / facilityOf(s).oilCap) * 0.6) : task === "commission" ? 0.02 * facNear * lp : 0, 0.5);
    const testFlare = task === "test" ? Math.pow(Math.sin(lp * Math.PI), 0.35) : task === "kill" ? 0.5 : 0;
    const prodFlare = producing ? Math.min(1, (s.prod.flared + s.prod.gas * 0.15) / 3) : 0;
    const flare = Math.max(testFlare * near, prodFlare * facNear);
    this.set("flare", flare * 0.2, 0.3);
    this.set("crackle", flare * 0.03 * (0.6 + 0.4 * Math.random()), 0.05);

    // Alarms.
    const kick = drillStage && d.kick && d.status !== "shut-in";
    const alarmKind = !s.started ? null : kick || (drillStage && d.influx > 60 && d.status !== "shut-in") ? "kick" : drillStage && !s.task && (d.status === "stuck" || d.status === "fish" || d.losing || (d.washout > 0 && d.flags.wash)) ? "beep" : s.stage === "produce" && s.prod.dead ? "slow" : null;
    this.alarmAcc += dt;
    let lvl = 0;
    let f = 900;
    if (alarmKind === "kick") {
      const hi = Math.floor(this.alarmAcc / 0.34) % 2 === 0;
      f = hi ? 980 : 720;
      lvl = 0.05;
    } else if (alarmKind === "beep") {
      lvl = this.alarmAcc % 0.5 < 0.25 ? 0.04 : 0;
      f = 860;
    } else if (alarmKind === "slow") {
      lvl = this.alarmAcc % 1.6 < 0.3 ? 0.03 : 0;
      f = 620;
    }
    if (s.paused) lvl *= 0.3;
    this.set("alarm", lvl, 0.01);
    this.hz("alarm", [f], 0.005);
  }
}
