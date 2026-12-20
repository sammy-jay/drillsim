import * as THREE from "three";
import type { Env, LostHole } from "@/lib/field/model";
import { PLANS, holeAt, type PlanId } from "@/lib/field/wells";
import { seabedY, yAt } from "./earth";
import { C, Stream, clamp01, halo, label, mat, rng } from "./kit";
import { Build, CHROME, DARK, RED, STEEL, YELLOW } from "./parts";

/*
 * A well drawn on the cross-section, following its real path: hole, casing, cement, drill
 * string with BHA, fish and fishing tools, completion and flow. Widths are exaggerated.
 */

/** Half widths of the three hole sections, scene units. */
const HOLE_R = [2.9, 2.1, 1.5];
const JOINT = 93;

type Sample = { x: number; y: number; nx: number; ny: number; tilt: number };

/** Position and sideways direction along a hole, with a small cache of stations. */
export class HolePath {
  constructor(
    readonly env: Env,
    readonly plan: PlanId,
    readonly sidetracks: readonly number[],
  ) {}
  at(md: number): Sample {
    const p = holeAt(this.plan, this.sidetracks, md);
    const dir = PLANS[this.plan].dir;
    const a = (p.inc * Math.PI) / 180;
    return { x: p.x, y: yAt(this.env, p.tvd), nx: Math.cos(a), ny: dir * Math.sin(a), tilt: dir * a };
  }
}

/** Flat band between two offsets from the path, e.g. the hole wall or a casing string. */
class Strip {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private uv: Float32Array;
  private a = -1;
  private b = -1;
  constructor(
    private path: HolePath,
    private o0: number,
    private o1: number,
    private z: number,
    m: THREE.Material,
    private n = 260,
    private step = 50,
  ) {
    this.pos = new Float32Array((n + 1) * 6);
    this.uv = new Float32Array((n + 1) * 4);
    const nor = new Float32Array((n + 1) * 6);
    for (let i = 2; i < nor.length; i += 3) nor[i] = 1;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(a: number, b: number) {
    if (!(b > a + 0.5)) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    if (Math.abs(a - this.a) < 0.5 && Math.abs(b - this.b) < 0.5) return;
    this.a = a;
    this.b = b;
    const n = Math.min(this.n, Math.max(1, Math.ceil((b - a) / this.step)));
    for (let i = 0; i <= n; i++) {
      const md = a + ((b - a) * i) / n;
      const s = this.path.at(md);
      const o = i * 6;
      this.pos[o] = s.x + s.nx * this.o0;
      this.pos[o + 1] = s.y + s.ny * this.o0;
      this.pos[o + 2] = this.z;
      this.pos[o + 3] = s.x + s.nx * this.o1;
      this.pos[o + 4] = s.y + s.ny * this.o1;
      this.pos[o + 5] = this.z;
      this.uv[i * 4] = 0;
      this.uv[i * 4 + 1] = md / 200;
      this.uv[i * 4 + 2] = 1;
      this.uv[i * 4 + 3] = md / 200;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.uv.needsUpdate = true;
    g.setDrawRange(0, n * 6);
  }
}

/** Round pipe along the path. `r` may vary with the distance above the bottom end. */
class Pipe {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private nor: Float32Array;
  private uv: Float32Array;
  private a = -1;
  private b = -1;
  private path: HolePath;
  constructor(
    path: HolePath,
    private r: (above: number) => number,
    private z: number,
    m: THREE.Material,
    private step: number,
    private n: number,
    private sides = 10,
  ) {
    this.path = path;
    const count = (n + 1) * (sides + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    this.uv = new Float32Array(count * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    const idx: number[] = [];
    const w = sides + 1;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < sides; k++) {
        const p = i * w + k;
        idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(a: number, b: number, path = this.path) {
    if (!(b > a + 0.5)) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    if (path === this.path && Math.abs(a - this.a) < 0.2 && Math.abs(b - this.b) < 0.2) return;
    this.path = path;
    this.a = a;
    this.b = b;
    const n = Math.min(this.n, Math.max(1, Math.ceil((b - a) / this.step)));
    for (let i = 0; i <= n; i++) {
      // Stations are counted from the bottom so collars and joints move with the string.
      const above = ((b - a) * i) / n;
      const s = path.at(b - above);
      const r = this.r(above);
      for (let k = 0; k <= this.sides; k++) {
        const t = (k / this.sides) * Math.PI * 2;
        const c = Math.cos(t);
        const q = Math.sin(t);
        const j = i * (this.sides + 1) + k;
        this.nor[j * 3] = s.nx * c;
        this.nor[j * 3 + 1] = s.ny * c;
        this.nor[j * 3 + 2] = q;
        this.pos[j * 3] = s.x + s.nx * c * r;
        this.pos[j * 3 + 1] = s.y + s.ny * c * r;
        this.pos[j * 3 + 2] = this.z + q * r;
        this.uv[j * 2] = k / this.sides;
        this.uv[j * 2 + 1] = above / JOINT;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    g.attributes.uv.needsUpdate = true;
    g.setDrawRange(0, n * this.sides * 6);
  }
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

function canvasMat(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, o: THREE.MeshStandardMaterialParameters) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, ...o });
}

/** Round shading across the band makes flat strips read as a bored hole or a pipe wall. */
function shade(c: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][]) {
  const g = c.createLinearGradient(0, 0, w, 0);
  for (const [o, col] of stops) g.addColorStop(o, col);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

type Mats = ReturnType<typeof makeMats>;
let shared: Mats | null = null;
function makeMats() {
  const r = rng(9);
  return {
    hole: canvasMat(
      128,
      256,
      (c) => {
        shade(c, 128, 256, [[0, "#3a2f24"], [0.08, "#1b1612"], [0.5, "#0c0a08"], [0.92, "#1b1612"], [1, "#3a2f24"]]);
        for (let i = 0; i < 260; i++) {
          c.fillStyle = `rgba(120,96,70,${r() * 0.16})`;
          c.fillRect(r() < 0.5 ? r() * 22 : 106 + r() * 22, r() * 256, 1 + r() * 6, 1 + r() * 3);
        }
      },
      { roughness: 1 },
    ),
    casing: canvasMat(
      32,
      128,
      (c) => {
        shade(c, 32, 128, [[0, "#4d555d"], [0.35, "#d4dbe1"], [0.6, "#9aa3ac"], [1, "#3f464d"]]);
        c.fillStyle = "rgba(30,34,38,0.55)";
        c.fillRect(0, 0, 32, 7);
        c.fillStyle = "rgba(255,255,255,0.25)";
        c.fillRect(0, 7, 32, 2);
      },
      { metalness: 0.75, roughness: 0.35 },
    ),
    cement: canvasMat(
      64,
      256,
      (c) => {
        c.fillStyle = "#b9b5ab";
        c.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 900; i++) {
          const v = 120 + r() * 110;
          c.fillStyle = `rgba(${v},${v * 0.98},${v * 0.93},0.5)`;
          c.fillRect(r() * 64, r() * 256, 1 + r() * 3, 1 + r() * 3);
        }
      },
      { roughness: 0.95 },
    ),
    cuttings: canvasMat(
      64,
      256,
      (c) => {
        c.clearRect(0, 0, 64, 256);
        for (let i = 0; i < 1500; i++) {
          const v = r();
          c.fillStyle = `rgba(${140 + v * 70},${105 + v * 60},${65 + v * 45},${0.5 + r() * 0.5})`;
          c.beginPath();
          c.arc(r() * 64, r() * 256, 0.8 + r() * 2.4, 0, 7);
          c.fill();
        }
      },
      { roughness: 1, transparent: true, depthWrite: false },
    ),
  };
}

function pipeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = "#98a1a9";
  x.fillRect(0, 0, 64, 256);
  // Tool joint once per 93 ft stand section, and a scribe line that shows rotation.
  x.fillStyle = "#59616a";
  x.fillRect(0, 0, 64, 30);
  x.fillStyle = "#c3cbd2";
  x.fillRect(0, 30, 64, 4);
  x.fillStyle = "rgba(30,34,38,0.6)";
  x.fillRect(8, 0, 9, 256);
  x.fillRect(40, 0, 6, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Sparks thrown off by a mill cutting steel. */
class Sparks {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  constructor(private n = 180) {
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n).fill(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
  }
  update(dt: number, rate: number, x: number, y: number) {
    let any = false;
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      if (this.life[i] >= 1) {
        if (rate <= 0 || Math.random() > dt * 9 * rate) {
          this.col[o] = this.col[o + 1] = this.col[o + 2] = 0;
          continue;
        }
        this.life[i] = 0;
        const a = Math.random() * Math.PI * 2;
        const v = 6 + Math.random() * 16;
        this.pos[o] = x + Math.cos(a) * 0.8;
        this.pos[o + 1] = y;
        this.pos[o + 2] = 1.2;
        this.vel[o] = Math.cos(a) * v;
        this.vel[o + 1] = 4 + Math.random() * 13;
        this.vel[o + 2] = 3 + Math.random() * 8;
      }
      any = true;
      this.life[i] += dt * 1.9;
      this.vel[o + 1] -= 26 * dt;
      for (let k = 0; k < 3; k++) this.pos[o + k] += this.vel[o + k] * dt;
      const f = Math.max(0, 1 - this.life[i]);
      this.col[o] = f * 1.6;
      this.col[o + 1] = f * f * 1.1;
      this.col[o + 2] = f * f * f * 0.6;
    }
    this.points.visible = any;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Well                                                                */
/* ------------------------------------------------------------------ */

export type RunKind = "overshot" | "washover" | "mill" | "magnet" | "basket" | "bare";

export type WellView = {
  t: number;
  dt: number;
  floorY: number;
  stringIn: boolean;
  depth: number;
  bitDepth: number;
  section: number;
  casingSet: number;
  casingRun: { i: number; p: number } | null;
  conductor: number;
  rpm: number;
  flow: number;
  drilling: boolean;
  kick: boolean;
  losing: boolean;
  stuck: "" | "pack" | "diff";
  shutIn: boolean;
  mw: number;
  cuttings: number;
  washout: number;
  fish: { kind: "string" | "junk"; top: number; base: number } | null;
  /** Special tool on the string. `carry`: it is bringing the fish out. */
  run: { kind: RunKind; md: number; work: number; carry: boolean } | null;
  /** Kick from a jar blow, 0..1. */
  jar: number;
  tool: number | null;
  tubing: number;
  perforate: number;
  perforated: boolean;
  production: { oil: number; wc: number } | null;
  plannedPath: number;
};

export const IDLE_VIEW: WellView = {
  t: 0,
  dt: 0,
  floorY: 0,
  stringIn: false,
  depth: 0,
  bitDepth: 0,
  section: 2,
  casingSet: 3,
  casingRun: null,
  conductor: 1,
  rpm: 0,
  flow: 0,
  drilling: false,
  kick: false,
  losing: false,
  stuck: "",
  shutIn: false,
  mw: 10,
  cuttings: 0,
  washout: 0,
  fish: null,
  run: null,
  jar: 0,
  tool: null,
  tubing: 1,
  perforate: 0,
  perforated: true,
  production: null,
  plannedPath: 0,
};

/** Bottom-hole assembly: bit sub, motor and MWD, collars, stabilisers, jars. */
function bhaRadius(above: number) {
  if (above < 12) return 0.6;
  for (const s of [30, 95, 190]) if (Math.abs(above - s) < 9) return 0.98;
  if (above < 420) return 0.62;
  if (above < 450) return 0.78;
  if (above < 700) return 0.5;
  return 0.36;
}

export class WellVisual {
  readonly group = new THREE.Group();
  private path: HolePath;
  private holes: Strip[] = [];
  private casings: Strip[][] = [];
  private cements: Strip[][] = [];
  private conductor: Strip[];
  private beds: Strip[];
  private string: Pipe;
  private bha: Pipe;
  private air: THREE.Mesh;
  private texs: THREE.Texture[] = [];
  private bit = new THREE.Group();
  private bitSpin = new THREE.Group();
  private bitHalo: THREE.Sprite;
  private runTool = new THREE.Group();
  private runSpin = new THREE.Group();
  private runKinds: Partial<Record<RunKind, THREE.Object3D>> = {};
  private fish: Pipe;
  private fishTop: THREE.Object3D;
  private junk: THREE.Object3D;
  private fishHalo: THREE.Sprite;
  private sparks = new Sparks();
  private tool: THREE.Mesh;
  private cable: Pipe;
  private cableAir: THREE.Mesh;
  private tubing: Pipe;
  private packer: THREE.Group;
  private perfs: THREE.InstancedMesh;
  private perfMat: THREE.MeshBasicMaterial;
  private perfN: number;
  private flash: THREE.PointLight | null = null;
  private streams: Record<"down" | "up" | "gas" | "loss" | "oil" | "squeeze" | "jet", Stream>;
  private planned: THREE.Line;
  private target: THREE.Mesh;
  private fishLabel: THREE.Object3D;
  private view: WellView = IDLE_VIEW;
  private fishSpan = { top: 0, base: 0 };
  readonly labels: THREE.Object3D[] = [];

  constructor(
    readonly env: Env,
    readonly plan: PlanId,
    sidetracks: readonly number[],
    lost: readonly LostHole[],
    /** The well being worked on (it owns the light and the moving parts). */
    active: boolean,
    name: string,
  ) {
    shared ??= makeMats();
    const M = shared;
    const P = PLANS[plan];
    this.path = new HolePath(env, plan, sidetracks);
    const add = (o: { mesh: THREE.Mesh }) => {
      this.group.add(o.mesh);
      return o;
    };
    // A sidetrack belongs to the section that was being drilled; casing set earlier keeps the old path.
    const sectionOf = (md: number) => (md <= P.shoes[0] ? 0 : md <= P.shoes[1] ? 1 : 2);
    const pathFor = (i: number) =>
      new HolePath(
        env,
        plan,
        sidetracks.filter((_, k) => sectionOf(lost[k]?.to ?? 0) <= i),
      );
    for (let i = 0; i < 3; i++) {
      const p = pathFor(i);
      const r = HOLE_R[i];
      const h = new Strip(p, -r, r, 0.32 + i * 0.01, M.hole);
      this.holes.push(h);
      add(h);
      const cs: Strip[] = [];
      const ce: Strip[] = [];
      for (const s of [-1, 1]) {
        const c = new Strip(p, s * r * 0.64, s * r * 0.82, 0.5 - i * 0.02, M.casing);
        const m = new Strip(p, s * r * 0.82, s * r, 0.46 - i * 0.02, M.cement);
        cs.push(c);
        ce.push(m);
        add(c);
        add(m);
      }
      this.casings.push(cs);
      this.cements.push(ce);
    }
    this.conductor = [-1, 1].map((s) => new Strip(this.path, s * 3.05, s * 3.5, 0.5, M.casing));
    this.conductor.forEach(add);

    // Holes left behind by sidetracks: plugged with cement, with the fish still inside.
    const rust = new THREE.MeshStandardMaterial({ color: "#8a4a2c", metalness: 0.5, roughness: 0.7, emissive: new THREE.Color("#5a1c08"), emissiveIntensity: 0.25 });
    lost.forEach((l) => {
      const p = new HolePath(env, plan, sidetracks.slice(0, l.n));
      const r = HOLE_R[sectionOf(l.to)];
      const h = new Strip(p, -r, r, 0.3, M.hole);
      h.set(l.ko, l.to);
      add(h);
      const plug = new Strip(p, -r * 0.95, r * 0.95, 0.42, M.cement);
      plug.set(l.ko + 20, Math.min(l.to, l.fish ? l.fish.top : l.to, l.ko + 420));
      add(plug);
      if (l.fish) {
        const f = new Pipe(p, (a) => bhaRadius(a) * 0.9, 0.6, rust, 12, 90);
        f.set(l.fish.top, l.fish.base);
        add(f);
      }
      const s = p.at(l.to);
      const lb = label(l.window ? "Plugged hole (window)" : "Plugged hole");
      lb.position.set(s.x - s.nx * 3, s.y - 2, 2);
      this.group.add(lb);
      this.labels.push(lb);
    });

    // Cuttings settle on the low side of an inclined hole, or around the pipe in a vertical one.
    const bedMat = M.cuttings.clone();
    this.beds = [-1, 1].map((s) => new Strip(this.path, s * 0.55, s * HOLE_R[2] * 0.98, 0.7, bedMat));
    this.beds.forEach(add);

    const tex = [pipeTexture(), pipeTexture()];
    this.texs = tex;
    const stringMat = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, metalness: 0.7, roughness: 0.36 });
    this.string = new Pipe(this.path, () => 0.36, 0.95, stringMat(tex[0]), 46, 320);
    this.bha = new Pipe(this.path, bhaRadius, 0.95, stringMat(tex[1]), 6, 130, 12);
    add(this.string);
    add(this.bha);
    const airGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 10);
    airGeo.translate(0, -0.5, 0);
    this.air = new THREE.Mesh(airGeo, mat("#8d959c", { metal: 0.85, rough: 0.3 }));
    this.air.position.x = P.slotX;
    this.group.add(this.air);

    // Drill bit: cutter blades on a tapered body.
    const bb = new Build();
    bb.cyl(STEEL(), 0.55, 0.9, 0, 0.5, 0, 0.5, 16);
    bb.cyl(DARK(), 0.55, 0.7, 0, -0.2, 0, 0.95, 18);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      bb.box(mat("#c9a14a", { metal: 0.8, rough: 0.3 }), 0.34, 0.85, 0.2, Math.cos(a) * 0.72, -0.4, Math.sin(a) * 0.72, -a);
      for (let j = 0; j < 3; j++) bb.ball(CHROME(), 0.1, Math.cos(a) * (0.45 + j * 0.2), -0.42 + j * 0.16, Math.sin(a) * (0.45 + j * 0.2), 1, 6);
    }
    this.bitSpin.add(bb.done());
    this.bit.add(this.bitSpin);
    this.bitHalo = halo("#ff7a2a", 6);
    this.bitHalo.position.z = 1.2;
    this.bit.add(this.bitHalo);
    this.group.add(this.bit);

    // Fishing and milling tools.
    const kind = (k: RunKind, fn: (b: Build) => void) => {
      const b = new Build();
      fn(b);
      const g = b.done();
      g.visible = false;
      this.runKinds[k] = g;
      this.runSpin.add(g);
    };
    const carbide = mat("#d7a53c", { metal: 0.7, rough: 0.35 });
    kind("overshot", (b) => {
      b.cyl(RED(), 0.72, 3.4, 0, -1.6, 0, 0.72, 20);
      b.cyl(STEEL(), 0.8, 0.5, 0, -2.1, 0, 0.74, 20);
      b.cyl(STEEL(), 0.4, 1, 0, 1.8, 0, 0.55, 16);
      b.cyl(CHROME(), 0.5, 2.4, 0, 2.8, 0, 0.5, 16);
      b.cyl(DARK(), 0.62, 0.3, 0, 3.8, 0, 0.62, 16);
    });
    kind("washover", (b) => {
      b.cyl(mat("#6f8f7c", { metal: 0.6, rough: 0.4 }), 0.95, 12, 0, 0, 0, 0.95, 22);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        b.box(carbide, 0.24, 0.5, 0.2, Math.cos(a) * 0.9, -0.4, Math.sin(a) * 0.9, -a);
      }
    });
    kind("mill", (b) => {
      b.cyl(STEEL(), 0.55, 1.6, 0, 0.9, 0, 0.5, 16);
      b.cyl(DARK(), 1.15, 0.9, 0, 0, 0, 0.8, 22);
      const r = rng(3);
      for (let k = 0; k < 40; k++) {
        const a = r() * Math.PI * 2;
        const q = Math.sqrt(r()) * 1.05;
        b.box(carbide, 0.22, 0.16, 0.2, Math.cos(a) * q, -0.1, Math.sin(a) * q, r() * 3);
      }
    });
    kind("magnet", (b) => {
      b.cyl(mat("#2f6fb0", { metal: 0.4 }), 0.95, 1.8, 0, 0, 0, 0.95, 22);
      b.cyl(CHROME(), 0.98, 0.25, 0, -0.1, 0, 0.98, 22);
      b.cyl(STEEL(), 0.5, 1, 0, 1.8, 0, 0.45, 14);
    });
    kind("basket", (b) => {
      b.cyl(YELLOW(), 1, 3.4, 0, 0.2, 0, 1, 22);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        b.box(carbide, 0.22, 0.35, 0.2, Math.cos(a) * 0.95, -0.1, Math.sin(a) * 0.95, -a);
        b.box(DARK(), 0.14, 1.6, 0.14, Math.cos(a) * 1, 1, Math.sin(a) * 1, -a);
      }
    });
    this.runTool.add(this.runSpin);
    this.group.add(this.runTool);

    this.fish = new Pipe(this.path, bhaRadius, 0.92, rust, 8, 130, 12);
    add(this.fish);
    const ft = new Build();
    const r = rng(12);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      ft.geo(rust, new THREE.ConeGeometry(0.16, 0.6 + r() * 0.8, 4), Math.cos(a) * 0.36, 0.2, Math.sin(a) * 0.36);
    }
    this.fishTop = ft.done();
    this.group.add(this.fishTop);
    const jk = new Build();
    for (const [x, y, rot] of [
      [-0.5, 0.3, 0.4],
      [0.55, 0.25, 1.8],
    ]) {
      const g = new THREE.ConeGeometry(0.55, 0.7, 10);
      g.rotateZ(rot);
      jk.geo(rust, g, x, y, 0);
      for (let k = 0; k < 6; k++) jk.ball(STEEL(), 0.11, x + Math.cos(k) * 0.45, y + Math.sin(k * 1.7) * 0.35, 0.35, 1, 6);
    }
    this.junk = jk.done();
    this.group.add(this.junk);
    this.fishHalo = halo("#ff3a2a", 6);
    this.group.add(this.fishHalo);
    this.fishLabel = label("Top of fish", "warn");
    this.group.add(this.fishLabel);
    this.labels.push(this.fishLabel);
    this.group.add(this.sparks.points);

    // Wireline.
    this.tool = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.6, 12), new THREE.MeshStandardMaterial({ color: C.yellow, emissive: new THREE.Color("#ffcc33"), emissiveIntensity: 0.5, metalness: 0.5, roughness: 0.4 }));
    const cableMat = new THREE.MeshBasicMaterial({ color: "#ffe08a" });
    this.cable = new Pipe(this.path, () => 0.07, 0.95, cableMat, 60, 260, 5);
    add(this.cable);
    const cg = new THREE.CylinderGeometry(0.04, 0.04, 1, 5);
    cg.translate(0, -0.5, 0);
    this.cableAir = new THREE.Mesh(cg, cableMat);
    this.cableAir.position.x = P.slotX;
    this.group.add(this.tool, this.cableAir);

    // Completion.
    this.tubing = new Pipe(this.path, (a) => (Math.abs((a % 400) - 200) < 16 ? 0.46 : 0.34), 0.95, mat("#8fb09d", { metal: 0.65, rough: 0.32 }), 40, 330);
    add(this.tubing);
    const pk = new Build();
    pk.cyl(mat("#c0503a", { metal: 0.4 }), HOLE_R[2] * 0.62, 1.5, 0, -0.75, 0, HOLE_R[2] * 0.62, 18);
    pk.cyl(DARK(), HOLE_R[2] * 0.64, 0.25, 0, -1, 0, HOLE_R[2] * 0.64, 18);
    pk.cyl(DARK(), HOLE_R[2] * 0.64, 0.25, 0, 0.75, 0, HOLE_R[2] * 0.64, 18);
    this.packer = pk.done();
    const ps = this.path.at(P.packer);
    this.packer.position.set(ps.x, ps.y, 0.7);
    this.packer.rotation.z = ps.tilt;
    this.packer.scale.z = 0.5;
    this.group.add(this.packer);

    const span = P.perf[1] - P.perf[0];
    this.perfN = Math.min(44, Math.max(10, Math.round(span / 22)));
    this.perfMat = new THREE.MeshBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0 });
    const pg = new THREE.ConeGeometry(0.16, 1, 5);
    pg.rotateZ(-Math.PI / 2);
    pg.translate(0.5, 0, 0);
    this.perfs = new THREE.InstancedMesh(pg, this.perfMat, this.perfN * 2);
    this.perfs.frustumCulled = false;
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < this.perfN; i++) {
      const s = this.path.at(P.perf[0] + (span * (i + 0.5)) / this.perfN);
      for (const k of [0, 1]) {
        const side = k ? 1 : -1;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), s.tilt + (k ? 0 : Math.PI));
        const off = HOLE_R[2] * 0.75 * side;
        m4.compose(new THREE.Vector3(s.x + s.nx * off, s.y + s.ny * off, 0.65), q, new THREE.Vector3(4.6, 1, 1));
        this.perfs.setMatrixAt(i * 2 + k, m4);
      }
    }
    this.group.add(this.perfs);
    if (active) {
      const mid = this.path.at((P.perf[0] + P.perf[1]) / 2);
      this.flash = new THREE.PointLight("#ffcf7a", 0, 80, 1.5);
      this.flash.position.set(mid.x, mid.y, 6);
      this.group.add(this.flash);
    }

    /* ----- flow ----- */
    const st = {
      down: new Stream(active ? 150 : 1, 0.9),
      up: new Stream(active ? 260 : 1, 1.05),
      gas: new Stream(active ? 100 : 1, 1.9),
      loss: new Stream(active ? 120 : 1, 1.4),
      oil: new Stream(170, 1.15),
      squeeze: new Stream(active ? 60 : 1, 1.2),
      jet: new Stream(active ? 40 : 1, 1.1),
    };
    this.streams = st;
    st.down.color.set("#58b6ff");
    st.up.color.set("#c98a4a");
    st.gas.color.set("#ff4d4d");
    st.loss.color.set("#ff9a3d");
    st.oil.color.set(P.role === "injector" ? "#4aa3ff" : "#39e07d");
    st.oil.color2 = new THREE.Color("#4aa3ff");
    st.squeeze.color.set("#b06cff");
    st.jet.color.set("#7fd0ff");
    for (const s of Object.values(st)) {
      s.active = false;
      s.points.visible = false;
      this.group.add(s.points);
    }
    const put = (md: number, off: number, z: number, out: THREE.Vector3) => {
      const s = this.path.at(md);
      out.set(s.x + s.nx * off, s.y + s.ny * off, z);
    };
    const bottom = () => (this.view.run ? this.view.run.md : this.view.bitDepth);
    st.down.setPath((u, i, out) => put(bottom() * u, i % 2 ? 0.1 : -0.1, 1.5, out));
    st.up.setPath((u, i, out) => {
      const md = bottom() * (1 - u);
      const sec = md < P.shoes[0] ? 0 : md < P.shoes[1] ? 1 : 2;
      const rr = HOLE_R[Math.min(sec, this.view.section)] * 0.52;
      put(md, (i % 2 ? 1 : -1) * (rr + (i % 3) * 0.1), 1.2, out);
    });
    st.gas.setPath((u, i, out) => put(this.view.bitDepth * (1 - u * (this.view.shutIn ? 0.2 : 1)), (i % 2 ? 1 : -1) * (0.85 + Math.sin(i * 7.3 + u * 20) * 0.3), 1.5, out));
    st.loss.setPath((u, i, out) => {
      const v = this.view;
      const d = Math.max(v.casingSet > 0 ? P.shoes[v.casingSet - 1] + 40 : 250, v.depth - 500);
      const a = (i / 120) * Math.PI * 2;
      const s = this.path.at(d);
      const rr = 1.6 + u * 18;
      out.set(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr * 0.28, 1.1);
    });
    st.oil.setPath((u, i, out) => {
      const inj = P.role === "injector";
      const k = inj ? 1 - u : u;
      const at = P.perf[0] + span * ((i * 0.618) % 1);
      // First leg: through the rock to the perforations; then along the tubing.
      if (k < 0.16) put(at, (i % 2 ? 1 : -1) * (1 + (1 - k / 0.16) * 11), 1.1, out);
      else put(at * (1 - (k - 0.16) / 0.84), i % 2 ? 0.12 : -0.12, 1.5, out);
    });
    st.squeeze.setPath((u, i, out) => put(this.view.depth - 60 - (i / 60) * 520, -HOLE_R[this.view.section] * 0.95 + u * 1.7, 1.5, out));
    st.jet.setPath((u, i, out) => {
      const s = this.path.at(this.view.depth * 0.6);
      const a = (i % 7) * 0.16 - 0.5;
      out.set(s.x + 0.4 + u * 2.4, s.y + a * u * 3, 1.6);
    });

    /* ----- plan ----- */
    this.planned = planLine(env, plan, P.color, sidetracks);
    this.group.add(this.planned);
    const ts = this.path.at((P.perf[0] + P.perf[1]) / 2);
    this.target = new THREE.Mesh(new THREE.TorusGeometry(7, 0.45, 8, 48), new THREE.MeshBasicMaterial({ color: P.color, transparent: true, opacity: 0 }));
    this.target.position.set(ts.x, ts.y, 1);
    this.group.add(this.target);
    const ls = this.path.at(P.perf[0]);
    const lb = label(`${name} · ${P.role === "injector" ? "injector" : P.id === "vertical" ? "vertical" : P.id === "horizontal" ? "horizontal" : "deviated"}`, active ? "accent" : "default");
    lb.position.set(ls.x + P.dir * 9, ls.y + 11, 2);
    this.group.add(lb);
    this.labels.push(lb);
  }

  /** Position on the section at a measured depth. */
  point(md: number) {
    return this.path.at(md);
  }

  update(v: WellView) {
    this.view = v;
    const P = PLANS[this.plan];
    const top = seabedY(this.env);
    // Hole and casing.
    for (let i = 0; i < 3; i++) {
      const from = i === 0 ? 0 : P.shoes[i - 1];
      const run = v.casingRun && v.casingRun.i === i ? v.casingRun.p : i < v.casingSet ? 1 : 0;
      const inSection = i === v.section || i < v.section;
      // A window sidetrack starts above the previous shoe.
      const start = i === v.section ? Math.min(from, ...(this.path.sidetracks.length ? this.path.sidetracks.filter((k) => k < from) : [from])) : from;
      this.holes[i].set(start, inSection ? Math.min(P.shoes[i], v.depth) : from);
      const pipe = Math.min(1, run / 0.6);
      const cement = Math.max(0, (run - 0.6) / 0.4);
      const toc = i === 0 ? 0 : P.shoes[i] * 0.55;
      for (const c of this.casings[i]) c.set(0, P.shoes[i] * pipe);
      for (const c of this.cements[i]) c.set(P.shoes[i] - (P.shoes[i] - toc) * cement, cement > 0 ? P.shoes[i] : 0);
    }
    for (const c of this.conductor) c.set(0, v.conductor * 250);

    // Drill string. With a parted string only the part above the break is on the hook.
    const end = v.run ? v.run.md : v.bitDepth;
    const stringIn = v.stringIn && end > 1;
    const collars = v.run ? 0 : Math.min(700, end);
    this.string.set(0, stringIn ? end - collars : 0);
    this.bha.set(end - collars, stringIn && !v.run ? end : 0);
    this.air.visible = v.stringIn;
    this.air.position.y = v.floorY;
    this.air.scale.y = Math.max(0.01, v.floorY - top);
    const turn = (v.rpm / 60) * v.dt * (v.stuck ? 0 : 0.35);
    for (const t of this.texs) t.offset.x = (t.offset.x + turn) % 1;
    const parted = v.fish?.kind === "string" && !v.run;
    this.bit.visible = stringIn && !v.run && !parted;
    const b = this.path.at(end);
    if (this.bit.visible) {
      const r = HOLE_R[Math.min(v.section, 2)];
      this.bit.position.set(b.x, b.y, 0.95);
      this.bit.rotation.z = b.tilt;
      this.bitSpin.scale.set(r * 0.92, 1.3, Math.min(0.75, r * 0.5));
      this.bitSpin.rotation.y += (v.rpm / 60) * v.dt * Math.PI * 2 * (v.stuck ? 0 : 1);
      this.bitHalo.material.color.set(v.stuck ? "#ff2a2a" : "#ff7a2a");
      this.bitHalo.material.opacity = v.stuck ? 0.4 : v.drilling ? 0.22 + Math.sin(v.t * 18) * 0.05 : 0.06;
    }

    // Fish, junk and the tools sent after them.
    const work = v.run?.work ?? 0;
    this.runTool.visible = Boolean(v.run) && v.stringIn;
    let sparkle = 0;
    if (v.run) {
      for (const [k, o] of Object.entries(this.runKinds)) o!.visible = k === v.run.kind;
      const jar = v.jar * 1.2;
      this.runTool.position.set(b.x, b.y + jar, 0.95);
      this.runTool.rotation.z = b.tilt;
      const r = HOLE_R[Math.min(v.section, 2)] * 0.72;
      this.runSpin.scale.set(r, 1, 0.7);
      this.runSpin.rotation.y += v.dt * (work > 0 && v.run.kind !== "overshot" && v.run.kind !== "magnet" ? 9 : 1.5);
      sparkle = v.run.kind === "mill" && work > 0 ? 1 : v.run.kind === "washover" && work > 0 ? 0.25 : 0;
    }
    this.sparks.update(v.dt, sparkle, b.x, b.y - 0.3);
    const f = v.fish;
    const isString = f?.kind === "string";
    this.fish.mesh.visible = false;
    this.fishTop.visible = isString === true;
    this.junk.visible = f?.kind === "junk";
    this.fishHalo.visible = this.fishLabel.visible = Boolean(f);
    if (f) {
      const len = f.base - f.top;
      const topMd = v.run?.carry ? Math.min(f.top, v.run.md) : f.top;
      this.fishSpan = { top: topMd, base: topMd + len };
      const s = this.path.at(isString ? this.fishSpan.top : v.run?.carry ? v.run.md + 6 : f.base - 12);
      if (isString) {
        this.fish.set(this.fishSpan.top, this.fishSpan.base);
        this.fishTop.position.set(s.x, s.y, 0.92);
        this.fishTop.rotation.z = s.tilt;
      } else {
        this.junk.position.set(s.x, s.y, 0.95);
        this.junk.rotation.z = s.tilt;
        if (work > 0 && v.run?.kind === "mill") this.junk.position.x += Math.sin(v.t * 50) * 0.08;
      }
      this.fishHalo.position.set(s.x, s.y, 2);
      this.fishHalo.material.opacity = 0.22 + Math.sin(v.t * 4) * 0.12;
      this.fishLabel.position.set(s.x + 4, s.y + 2, 2);
      (this.fishLabel as unknown as { element: HTMLElement }).element.textContent = isString ? "Top of fish" : "Junk";
    }

    // Cuttings bed around the collars.
    const bed = clamp01(v.cuttings);
    const bedMat = this.beds[0].mesh.material as THREE.MeshStandardMaterial;
    bedMat.opacity = bed;
    const inc = Math.abs(b.tilt);
    const bedFrom = Math.max(v.casingSet > 0 ? P.shoes[Math.min(2, v.casingSet - 1)] : 0, v.depth - 2400 * (0.3 + bed));
    for (let i = 0; i < 2; i++) {
      const low = (i ? 1 : -1) * P.dir < 0;
      this.beds[i].set(bedFrom, stringIn && bed > 0.05 && v.section < 3 && (inc < 0.25 || low) ? v.depth - 6 : 0);
    }

    // Mud, gas, losses.
    const st = this.streams;
    const pumping = stringIn && v.flow > 50 && !v.shutIn && !parted;
    st.down.active = st.up.active = pumping && v.dt > 0;
    st.down.speed = st.up.speed = 0.05 + v.flow / 6000;
    st.down.color.setHSL(0.58 - clamp01((v.mw - 8.6) / 4) * 0.2, 0.85, 0.62);
    st.gas.active = v.kick && v.stringIn;
    st.gas.speed = v.shutIn ? 0.05 : 0.22;
    st.loss.active = v.losing;
    st.loss.speed = 0.25;
    st.squeeze.active = v.stuck === "diff";
    st.squeeze.speed = 0.5;
    st.jet.active = v.washout > 0.2 && pumping;
    st.jet.speed = 1.4;
    st.oil.active = v.production !== null && v.production.oil > 1;
    if (v.production) {
      st.oil.speed = 0.05 + Math.min(0.22, v.production.oil / 60000);
      st.oil.mix = v.production.wc;
    }
    for (const s of Object.values(st)) s.update(v.dt);

    // Wireline.
    this.tool.visible = this.cableAir.visible = v.tool !== null;
    this.cable.set(0, v.tool ?? 0);
    if (v.tool !== null) {
      const s = this.path.at(Math.max(0, v.tool - 70));
      this.tool.position.set(s.x, s.y, 0.95);
      this.tool.rotation.z = s.tilt;
      this.cableAir.position.y = v.floorY;
      this.cableAir.scale.y = Math.max(0.01, v.floorY - top);
    }

    // Completion.
    this.tubing.set(0, v.tubing > 0 ? P.packer * v.tubing + (v.tubing >= 1 ? 60 : 0) : 0);
    this.packer.visible = v.tubing >= 1;
    const firing = v.perforate > 0 && v.perforate < 1;
    this.perfMat.opacity = v.perforated ? 0.85 : firing ? Math.min(1, v.perforate * 3) : 0;
    this.perfMat.color.set(firing ? "#fff1b0" : P.role === "injector" ? "#7cc4ff" : "#ffb347");
    this.perfs.count = v.perforated ? this.perfN * 2 : firing ? Math.round(clamp01(v.perforate * 1.2) * this.perfN) * 2 : 0;
    this.perfs.visible = this.perfs.count > 0;
    if (this.flash) this.flash.intensity = firing ? (Math.sin(v.t * 40) > 0.2 ? 6000 : 400) : 0;

    // Plan overlay.
    const pm = this.planned.material as THREE.LineDashedMaterial;
    pm.opacity = v.plannedPath;
    this.planned.visible = pm.opacity > 0.01;
    const tm = this.target.material as THREE.MeshBasicMaterial;
    tm.opacity = v.plannedPath * (0.6 + Math.sin(v.t * 3) * 0.3);
    this.target.visible = tm.opacity > 0.01;
    this.target.rotation.z = v.t * 0.4;
  }

  dispose() {
    for (const l of this.labels) (l as unknown as { element: HTMLElement }).element.remove();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    for (const t of this.texs) t.dispose();
    this.group.removeFromParent();
  }
}

/** Dashed planned trajectory. */
export function planLine(env: Env, plan: PlanId, color: string, sidetracks: readonly number[] = []) {
  const p = new HolePath(env, plan, sidetracks);
  const td = PLANS[plan].shoes[2];
  const pts: THREE.Vector3[] = [];
  for (let md = 0; md <= td; md += 60) {
    const s = p.at(md);
    pts.push(new THREE.Vector3(s.x, s.y, 1.2));
  }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color, dashSize: 4, gapSize: 2.6, transparent: true, opacity: 0 }));
  l.computeLineDistances();
  l.frustumCulled = false;
  return l;
}
