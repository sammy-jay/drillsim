import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { beamGeo, mat, rng } from "./kit";

/*
 * Detailed equipment built from many small pieces. A Build collects geometry per material and
 * merges it, so a rig floor with hundreds of parts still costs only a handful of draw calls.
 */

type V3 = [number, number, number];
const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

export class Build {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  /** Run `fn` with everything it adds moved to (x, y, z) and turned by `ry`. */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }

  geo(m: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    if (x || y || z) g.translate(x, y, z);
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    const list = this.parts.get(m);
    if (list) list.push(g);
    else this.parts.set(m, [g]);
    return this;
  }

  /** Box with its base at y. */
  box(m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    return this.geo(m, g, x, y + h / 2, z);
  }

  /** Vertical cylinder with its base at y. */
  cyl(m: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, rTop = r, seg = 16) {
    return this.geo(m, new THREE.CylinderGeometry(rTop, r, h, seg), x, y + h / 2, z);
  }

  /** Horizontal cylinder centred at (x, y, z). */
  hcyl(m: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: "x" | "z" = "x", seg = 16) {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === "x") g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    return this.geo(m, g, x, y, z);
  }

  ball(m: THREE.Material, r: number, x: number, y: number, z: number, sy = 1, seg = 12) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1));
    if (sy !== 1) g.scale(1, sy, 1);
    return this.geo(m, g, x, y, z);
  }

  torus(m: THREE.Material, r: number, tube: number, x: number, y: number, z: number, axis: "x" | "y" | "z" = "y", seg = 20) {
    const g = new THREE.TorusGeometry(r, tube, 6, seg);
    if (axis === "y") g.rotateX(Math.PI / 2);
    else if (axis === "x") g.rotateY(Math.PI / 2);
    return this.geo(m, g, x, y, z);
  }

  /** Body of revolution from [radius, height] pairs. */
  lathe(m: THREE.Material, pts: [number, number][], x: number, y: number, z: number, seg = 24) {
    return this.geo(m, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), x, y, z);
  }

  /** Square section from a to b. */
  beam(m: THREE.Material, a: V3, b: V3, t: number) {
    return this.geo(m, beamGeo(v3(a), v3(b), t));
  }

  /** Round bar from a to b. */
  rod(m: THREE.Material, a: V3, b: V3, r: number, seg = 7) {
    const A = v3(a);
    const dir = v3(b).sub(A);
    const len = dir.length();
    if (len < 1e-4) return this;
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    return this.geo(m, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }

  /** Pipework through the points, with ball elbows at the corners. */
  pipe(m: THREE.Material, pts: V3[], r: number, seg = 10) {
    for (let i = 1; i < pts.length; i++) {
      this.rod(m, pts[i - 1], pts[i], r, seg);
      if (i < pts.length - 1) this.ball(m, r * 1.12, ...pts[i], 1, 8);
    }
    return this;
  }

  /** Guard rail: posts every ~1.8 m, top rail, mid rail and toe board. */
  rail(pts: V3[], h = 1.1, m: THREE.Material = YELLOW()) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.max(1, Math.round(len / 1.8));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const u = k / n;
        const p: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
        this.rod(m, p, [p[0], p[1] + h, p[2]], 0.035, 5);
      }
      for (const y of [h, h * 0.55]) this.rod(m, [a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.035, 5);
      this.beam(m, [a[0], a[1] + 0.08, a[2]], [b[0], b[1] + 0.08, b[2]], 0.06);
    }
    return this;
  }

  /** Stairway from a (bottom) to b (top) with treads and hand rails. */
  stairs(a: V3, b: V3, w = 1.1) {
    const steel = DARK();
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const run = Math.hypot(dx, dz) || 1;
    const px = (-dz / run) * (w / 2);
    const pz = (dx / run) * (w / 2);
    const n = Math.max(2, Math.round((b[1] - a[1]) / 0.28));
    const ry = Math.atan2(-dz, dx);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      this.box(steel, 0.28, 0.04, w, a[0] + dx * u, a[1] + (b[1] - a[1]) * u, a[2] + dz * u, ry);
    }
    for (const s of [-1, 1]) {
      const A: V3 = [a[0] + px * s, a[1], a[2] + pz * s];
      const D: V3 = [b[0] + px * s, b[1], b[2] + pz * s];
      this.beam(steel, A, D, 0.18);
      this.rail([A, D], 1);
    }
    return this;
  }

  /** Caged vertical ladder. */
  ladder(x: number, y: number, z: number, h: number, side: 1 | -1 = 1) {
    const m = YELLOW();
    for (const s of [-0.22, 0.22]) this.rod(m, [x + s, y, z], [x + s, y + h, z], 0.03, 5);
    for (let k = 0.3; k < h; k += 0.4) this.rod(m, [x - 0.22, y + k, z], [x + 0.22, y + k, z], 0.02, 4);
    for (let k = 2.4; k < h; k += 1.3) this.torus(m, 0.4, 0.025, x, y + k, z + 0.36 * side, "y", 10);
    return this;
  }

  /** Flanged pipe valve with a handwheel, on a run along `axis`. */
  valve(x: number, y: number, z: number, r: number, axis: "x" | "z" = "x", m: THREE.Material = RED(), wheel: "y" | "front" = "y") {
    this.hcyl(m, r * 1.5, r * 2.4, x, y, z, axis, 12);
    for (const s of [-1, 1]) this.hcyl(STEEL(), r * 2, r * 0.5, x + (axis === "x" ? s * r * 1.9 : 0), y, z + (axis === "z" ? s * r * 1.9 : 0), axis, 12);
    if (wheel === "y") {
      this.cyl(STEEL(), r * 0.5, r * 3, x, y, z, r * 0.5, 8);
      this.torus(YELLOW(), r * 1.5, r * 0.16, x, y + r * 3.1, z, "y", 14);
    } else {
      this.hcyl(STEEL(), r * 0.5, r * 3, x, y, z + r * 1.5, "z", 8);
      this.torus(YELLOW(), r * 1.5, r * 0.16, x, y, z + r * 3.1, "z", 14);
    }
    return this;
  }

  /** Crew member in coveralls and a hard hat, feet at (x, y, z). */
  person(x: number, y: number, z: number, ry: number, suit: THREE.Material = ORANGE(), hat: THREE.Material | null = YELLOW(), pose: "stand" | "work" = "stand") {
    return this.at(x, y, z, ry, () => {
      const skin = mat("#8a5a3c", { metal: 0, rough: 0.8 });
      const boot = mat("#1c1c1c", { metal: 0, rough: 0.9 });
      for (const s of [-0.11, 0.11]) {
        this.box(boot, 0.13, 0.12, 0.28, s, 0, 0.04);
        this.cyl(suit, 0.085, 0.78, s, 0.1, 0, 0.1, 7);
      }
      this.cyl(suit, 0.17, 0.62, 0, 0.84, 0, 0.21, 8);
      this.box(mat("#e8e4c8", { metal: 0, rough: 0.5 }), 0.4, 0.06, 0.37, 0, 1.12, 0);
      const reach = pose === "work" ? 0.45 : 0.06;
      for (const s of [-1, 1]) {
        this.rod(suit, [s * 0.25, 1.4, 0], [s * 0.3, 1.12, reach * 0.5], 0.065, 6);
        this.rod(suit, [s * 0.3, 1.12, reach * 0.5], [s * 0.24, pose === "work" ? 1.12 : 0.86, reach], 0.055, 6);
      }
      this.ball(skin, 0.12, 0, 1.6, 0, 1.15, 8);
      if (hat) {
        this.ball(hat, 0.155, 0, 1.68, 0, 0.75, 9);
        this.cyl(hat, 0.2, 0.025, 0, 1.66, 0.02, 0.2, 9);
      } else this.ball(mat("#2a1d14", { metal: 0, rough: 0.9 }), 0.125, 0, 1.64, -0.01, 0.7, 8);
    });
  }

  /** Capped horizontal vessel on saddles. */
  vessel(m: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: "x" | "z" = "x", saddles = true) {
    this.hcyl(m, r, len, x, y, z, axis, 24);
    for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(r, 20, 12);
      if (axis === "x") g.scale(0.5, 1, 1);
      else g.scale(1, 1, 0.5);
      this.geo(m, g, x + (axis === "x" ? (s * len) / 2 : 0), y, z + (axis === "z" ? (s * len) / 2 : 0));
      if (saddles) {
        const o = s * len * 0.32;
        if (axis === "x") this.box(DARK(), 0.4, y, r * 1.5, x + o, 0, z);
        else this.box(DARK(), r * 1.5, y, 0.4, x, 0, z + o);
      }
      this.hcyl(STEEL(), r * 1.03, 0.1, x + (axis === "x" ? s * len * 0.46 : 0), y, z + (axis === "z" ? s * len * 0.46 : 0), axis, 24);
    }
    return this;
  }

  /** Corrugated steel container or cabin, base at y, long side along x. */
  cabin(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, opts: { windows?: THREE.Material; ac?: boolean; door?: boolean } = {}) {
    this.box(m, w, h, d, x, y, z);
    for (let k = -w / 2 + 0.3; k < w / 2; k += 0.45) for (const s of [-1, 1]) this.box(m, 0.16, h - 0.3, 0.06, x + k, y + 0.15, z + s * (d / 2 + 0.02));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(DARK(), 0.18, h + 0.06, 0.18, x + sx * (w / 2 - 0.05), y, z + sz * (d / 2 - 0.05));
    if (opts.windows)
      for (let k = -w / 2 + 1.6; k < w / 2 - 1; k += 2.4) for (const s of [-1, 1]) this.box(opts.windows, 1.1, 0.75, 0.1, x + k, y + h * 0.48, z + s * (d / 2 + 0.06));
    if (opts.door !== false) this.box(DARK(), 0.95, 2.05, 0.1, x - w / 2 + 0.75, y, z + d / 2 + 0.06);
    if (opts.ac) {
      this.box(mat("#c8c8c2"), 1, 0.7, 0.5, x + w / 2 - 1, y + h * 0.5, z - d / 2 - 0.28);
      this.box(mat("#c8c8c2"), 1.4, 0.6, 1, x + w / 4, y + h, z);
    }
    return this;
  }

  /** Merge everything into one group, one mesh per material. */
  done(): THREE.Group {
    const group = new THREE.Group();
    for (const [m, list] of this.parts) {
      const mixed = list.some((g) => !g.index);
      const geos = mixed ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list;
      const merged = mergeGeometries(geos);
      if (!merged) continue;
      geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, m);
      const basic = m instanceof THREE.MeshBasicMaterial;
      mesh.castShadow = !basic;
      mesh.receiveShadow = !basic;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

/* Common paints. */
export const YELLOW = () => mat("#e3ab1c", { metal: 0.3, rough: 0.5 });
export const DARK = () => mat("#3c4248", { metal: 0.6, rough: 0.55 });
export const STEEL = () => mat("#9aa1a9", { metal: 0.85, rough: 0.34 });
export const CHROME = () => mat("#c4c9ce", { metal: 0.95, rough: 0.16 });
export const RED = () => mat("#b8301f", { metal: 0.4, rough: 0.45 });
export const ORANGE = () => mat("#d8601c", { metal: 0.1, rough: 0.75 });
export const BLUE = () => mat("#27548a", { metal: 0.4, rough: 0.5 });
export const WHITE = () => mat("#e4e4de", { metal: 0.25, rough: 0.5 });
export const RUBBER = () => mat("#1a1b1d", { metal: 0.05, rough: 0.85 });
export const GRATE = () => mat("#70767c", { metal: 0.65, rough: 0.6 });

/* ------------------------------------------------------------------ */
/* Moving hose or cable                                                */
/* ------------------------------------------------------------------ */

/** Round hose hanging between two moving points. */
export class Hose {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private nor: Float32Array;
  constructor(
    private r: number,
    m: THREE.Material,
    private n = 22,
    private sides = 8,
  ) {
    const count = (n + 1) * (sides + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor, 3));
    const idx: number[] = [];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < sides; k++) {
        const a = i * (sides + 1) + k;
        const b = a + sides + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** Cubic through a, b with control handles pulled down by `sag`. */
  set(a: THREE.Vector3, b: THREE.Vector3, sagA: number, sagB: number, bow = new THREE.Vector3()) {
    const c1 = a.clone().add(new THREE.Vector3(bow.x, -sagA, bow.z));
    const c2 = b.clone().add(new THREE.Vector3(bow.x, -sagB, bow.z));
    const curve = new THREE.CubicBezierCurve3(a, c1, c2, b);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const ref = new THREE.Vector3(0.12, 0.05, 1).normalize();
    for (let i = 0; i <= this.n; i++) {
      const u = i / this.n;
      curve.getPoint(u, p);
      curve.getTangent(u, t);
      side.crossVectors(t, ref).normalize();
      up.crossVectors(side, t).normalize();
      for (let k = 0; k <= this.sides; k++) {
        const ang = (k / this.sides) * Math.PI * 2;
        const cx = Math.cos(ang);
        const sx = Math.sin(ang);
        const o = (i * (this.sides + 1) + k) * 3;
        const nx = side.x * cx + up.x * sx;
        const ny = side.y * cx + up.y * sx;
        const nz = side.z * cx + up.z * sx;
        this.nor[o] = nx;
        this.nor[o + 1] = ny;
        this.nor[o + 2] = nz;
        this.pos[o] = p.x + nx * this.r;
        this.pos[o + 1] = p.y + ny * this.r;
        this.pos[o + 2] = p.z + nz * this.r;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Textures                                                            */
/* ------------------------------------------------------------------ */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const signs = new Map<string, THREE.MeshStandardMaterial>();

/**
 * A painted site sign: a coloured board with a border and one to three lines of text. Shared
 * and cached like `mat()`, so never dispose it.
 */
export function signMat(lines: string[], bg: string, fg = "#ffffff", w = 512, h = 256) {
  const key = `${lines.join("|")}|${bg}|${fg}|${w}x${h}`;
  let m = signs.get(key);
  if (!m) {
    const map = canvasTexture(w, h, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = fg;
      c.lineWidth = h * 0.035;
      c.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
      c.fillStyle = fg;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const n = lines.length;
      const size0 = (h * 0.6) / n;
      lines.forEach((t, i) => {
        // Text width scales with the font size: measure once and shrink to fit.
        c.font = `700 ${size0}px Arial, Helvetica, sans-serif`;
        const fit = (w * 0.84) / Math.max(1, c.measureText(t).width);
        if (fit < 1) c.font = `700 ${Math.max(10, Math.floor(size0 * fit))}px Arial, Helvetica, sans-serif`;
        c.fillText(t, w / 2, h / 2 + (i - (n - 1) / 2) * size0 * 1.18);
      });
    });
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.05 });
    signs.set(key, m);
  }
  return m;
}

/** Rows of cabin windows. The lit panes glow through `emissiveIntensity`. */
export function windowWall(cols: number, rows: number, wall = "#dfe0da") {
  const r = rng(cols * 31 + rows);
  const lit: boolean[] = Array.from({ length: cols * rows }, () => r() > 0.35);
  const paint = (glow: boolean) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = glow ? "#000" : wall;
    c.fillRect(0, 0, cols * 48, rows * 64);
    for (let y = 0; y < rows; y++) {
      if (!glow) {
        c.fillStyle = "rgba(60,60,60,0.35)";
        c.fillRect(0, y * 64, cols * 48, 2);
        for (let k = 0; k < cols * 2; k++) {
          c.fillStyle = `rgba(110,70,40,${0.05 + r() * 0.12})`;
          c.fillRect(r() * cols * 48, y * 64, 1.5 + r() * 3, 20 + r() * 44);
        }
      }
      for (let x = 0; x < cols; x++) {
        const on = lit[y * cols + x];
        c.fillStyle = glow ? (on ? "#ffd890" : "#000") : "#22313d";
        c.fillRect(x * 48 + 13, y * 64 + 18, 22, 24);
        if (!glow) {
          c.strokeStyle = "#8f9290";
          c.lineWidth = 2;
          c.strokeRect(x * 48 + 12, y * 64 + 17, 24, 26);
          c.fillStyle = "rgba(190,215,230,0.35)";
          c.fillRect(x * 48 + 15, y * 64 + 20, 7, 20);
        }
      }
    }
  };
  return new THREE.MeshStandardMaterial({
    map: canvasTexture(cols * 48, rows * 64, paint(false)),
    emissiveMap: canvasTexture(cols * 48, rows * 64, paint(true)),
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0,
    metalness: 0.15,
    roughness: 0.5,
  });
}

/** Painted helideck: circle, H and edge marking. */
function helideckMaterial() {
  return new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 512, (c) => {
      c.fillStyle = "#2f4436";
      c.fillRect(0, 0, 512, 512);
      const r = rng(5);
      for (let i = 0; i < 1800; i++) {
        c.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},0.04)`;
        c.fillRect(r() * 512, r() * 512, 3 + r() * 10, 2);
      }
      c.strokeStyle = "#e9e9e2";
      c.lineWidth = 9;
      c.beginPath();
      c.arc(256, 256, 244, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = "#e8b923";
      c.lineWidth = 20;
      c.beginPath();
      c.arc(256, 256, 130, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#f1f1ea";
      c.fillRect(204, 180, 24, 152);
      c.fillRect(284, 180, 24, 152);
      c.fillRect(204, 244, 104, 24);
      c.font = "bold 30px sans-serif";
      c.textAlign = "center";
      c.fillText("DRILLSIM", 256, 430);
      c.fillText("12.8 t", 256, 108);
    }),
    roughness: 0.85,
    metalness: 0.05,
  });
}

/** Octagonal helideck with net, supports and perimeter lights. Deck surface at y = 0. */
export function helideck(r: number, lampMat: THREE.Material) {
  const g = new THREE.Group();
  const b = new Build();
  b.cyl(DARK(), r, 0.5, 0, -0.55, 0, r, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a2 = a + Math.PI / 4;
    const p: V3 = [Math.sin(a) * r, 0, Math.cos(a) * r];
    const q: V3 = [Math.sin(a2) * r, 0, Math.cos(a2) * r];
    const o = 1.14;
    b.rod(GRATE(), p, [p[0] * o, -0.15, p[2] * o], 0.05, 5);
    b.rod(GRATE(), [p[0] * o, -0.15, p[2] * o], [q[0] * o, -0.15, q[2] * o], 0.06, 5);
    b.rod(GRATE(), [p[0] * 1.07, -0.08, p[2] * 1.07], [q[0] * 1.07, -0.08, q[2] * 1.07], 0.03, 4);
    b.beam(WHITE(), [p[0] * 0.9, -0.5, p[2] * 0.9], [p[0] * 0.35, -5.5, p[2] * 0.35], 0.35);
    for (const u of [0, 0.5]) b.ball(lampMat, 0.16, p[0] + (q[0] - p[0]) * u, 0.12, p[2] + (q[2] - p[2]) * u, 1, 6);
  }
  g.add(b.done());
  const top = new THREE.Mesh(new THREE.CircleGeometry(r * 0.995, 8, Math.PI / 8), helideckMaterial());
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.02;
  top.receiveShadow = true;
  g.add(top);
  return g;
}

/* ------------------------------------------------------------------ */
/* Deck equipment                                                      */
/* ------------------------------------------------------------------ */

/** Pedestal crane with a lattice boom. Returns the slewing part so it can turn. */
export function crane(len = 34, luff = 0.5) {
  const g = new THREE.Group();
  const base = new Build();
  base.cyl(WHITE(), 1.5, 8, 0, 0, 0, 1.3, 20);
  base.cyl(DARK(), 1.9, 0.5, 0, 8, 0, 1.9, 24);
  base.ladder(0, 0, 1.6, 8);
  g.add(base.done());
  const slew = new THREE.Group();
  slew.position.y = 8.5;
  const b = new Build();
  b.box(YELLOW(), 3.6, 2.4, 5.2, 0, 0, -1.2);
  b.box(DARK(), 3, 1.6, 1.6, 0, 0.4, -4.2);
  b.box(WHITE(), 1.5, 2, 1.8, 2.2, 0, 1);
  b.box(mat("#1c2a33", { metal: 0.6, rough: 0.12 }), 1.3, 1.1, 0.1, 2.2, 0.7, 1.95);
  b.beam(YELLOW(), [-1.1, 2.2, -1.5], [0, 8, -2.4], 0.28);
  b.beam(YELLOW(), [1.1, 2.2, -1.5], [0, 8, -2.4], 0.28);
  // Boom along +z, luffed up.
  const tip: V3 = [0, 1.4 + Math.sin(luff) * len, 1.2 + Math.cos(luff) * len];
  const foot: V3 = [0, 1.4, 1.2];
  const w0 = 1.5;
  const corner = (u: number, sx: number, sy: number): V3 => {
    const w = w0 * (1 - u * 0.65) * Math.min(1, 0.3 + u * 6) * 0.5;
    return [
      sx * w,
      foot[1] + (tip[1] - foot[1]) * u + sy * w * Math.cos(luff),
      foot[2] + (tip[2] - foot[2]) * u - sy * w * Math.sin(luff),
    ];
  };
  const bays = 13;
  for (let i = 0; i < bays; i++) {
    const u = i / bays;
    const w = (i + 1) / bays;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      b.rod(YELLOW(), corner(u, sx, sy), corner(w, sx, sy), 0.09, 6);
      b.rod(YELLOW(), corner(u, sx, sy), corner(w, sx * (sy > 0 ? -1 : 1), sy > 0 ? 1 : -sy), 0.045, 5);
      b.rod(YELLOW(), corner(u, sx, sy), corner(w, sx, -sy), 0.045, 5);
    }
  }
  for (const sx of [-0.25, 0.25]) b.rod(RUBBER(), [sx, 8, -2.4], [sx * 0.5, tip[1], tip[2]], 0.04, 4);
  b.rod(RUBBER(), tip, [tip[0], tip[1] - len * 0.42, tip[2]], 0.035, 4);
  b.box(YELLOW(), 0.5, 0.8, 0.4, 0, tip[1] - len * 0.42 - 0.8, tip[2]);
  b.torus(STEEL(), 0.28, 0.07, 0, tip[1] - len * 0.42 - 1.05, tip[2], "z", 12);
  slew.add(b.done());
  g.add(slew);
  return { group: g, slew };
}

/** Enclosed lifeboat in its davit, long side along x. */
export function lifeboat(b: Build, x: number, y: number, z: number, out: 1 | -1) {
  const orange = mat("#e8541a", { metal: 0.05, rough: 0.45 });
  const hull = new THREE.SphereGeometry(1, 18, 12);
  hull.scale(4.2, 1.5, 1.5);
  b.geo(orange, hull, x, y + 1.6, z + out * 1.9);
  b.box(orange, 2, 0.9, 1.4, x - 0.6, y + 2.7, z + out * 1.9);
  b.box(mat("#1c2a33", { metal: 0.6, rough: 0.12 }), 1.7, 0.35, 1.45, x - 0.6, y + 3, z + out * 1.9);
  for (const s of [-2.6, 2.6]) {
    b.beam(WHITE(), [x + s, y, z], [x + s, y + 4.6, z + out * 0.4], 0.28);
    b.beam(WHITE(), [x + s, y + 4.6, z + out * 0.4], [x + s, y + 5, z + out * 2.2], 0.24);
    b.rod(RUBBER(), [x + s, y + 5, z + out * 2.2], [x + s, y + 2.9, z + out * 1.9], 0.03, 4);
  }
}

/** Triplex mud pump skid, along x, base at y. */
export function mudPump(b: Build, x: number, y: number, z: number) {
  const body = mat("#2d6f8f", { metal: 0.45, rough: 0.45 });
  b.box(DARK(), 8.4, 0.5, 2.8, x, y, z);
  // Power end, liner housing and fluid end with three valve pots.
  b.box(body, 3, 1.7, 2.3, x + 0.2, y + 0.5, z);
  b.hcyl(body, 1.1, 2.3, x + 0.6, y + 1.9, z, "z", 22);
  b.hcyl(mat("#b33a22"), 1.35, 0.35, x + 0.6, y + 1.6, z + 1.35, "z", 24);
  for (const k of [-0.7, 0, 0.7]) {
    b.hcyl(CHROME(), 0.22, 1.5, x - 2, y + 1.3, z + k, "x", 12);
    b.box(STEEL(), 0.9, 1.4, 0.55, x - 2.95, y + 0.7, z + k);
    b.cyl(STEEL(), 0.24, 0.35, x - 2.95, y + 2.1, z + k, 0.24, 6);
  }
  // Pulsation dampener, discharge strainer and suction manifold.
  b.ball(RED(), 0.55, x - 3.1, y + 3.2, z + 0.1, 1.1, 16);
  b.cyl(STEEL(), 0.18, 0.8, x - 3.1, y + 2.3, z + 0.1);
  b.hcyl(STEEL(), 0.16, 2.6, x - 3.5, y + 2, z, "z", 10);
  b.hcyl(DARK(), 0.22, 2.6, x - 3.1, y + 0.55, z, "z", 10);
  // Two electric motors with belt guard.
  b.hcyl(mat("#4a5a66", { metal: 0.5 }), 0.75, 2.1, x + 3, y + 1.4, z - 0.2, "x", 18);
  for (let k = 0; k < 6; k++) b.hcyl(DARK(), 0.79, 0.08, x + 2.2 + k * 0.32, y + 1.4, z - 0.2, "x", 18);
  b.box(YELLOW(), 1.2, 1.9, 0.5, x + 1.9, y + 0.5, z + 1.3);
}

/** Generator set in a container with radiator and exhausts. */
export function genset(b: Build, x: number, y: number, z: number, m: THREE.Material = mat("#d8d9d2", { metal: 0.3 })) {
  b.cabin(m, 8, 2.9, 2.6, x, y, z, { door: true });
  b.box(DARK(), 0.15, 2.2, 2.1, x + 4.05, y + 0.35, z);
  for (let k = 0; k < 8; k++) b.box(GRATE(), 0.1, 0.1, 2.1, x + 4.14, y + 0.5 + k * 0.26, z);
  for (const k of [-0.7, 0.4]) {
    b.cyl(DARK(), 0.35, 0.9, x + k * 2, y + 2.9, z - 0.3, 0.35, 12);
    b.cyl(STEEL(), 0.14, 1.7, x + k * 2, y + 3.6, z - 0.3, 0.14, 10);
  }
}

/** Shale shaker, about 3 m long in x. */
export function shaker(b: Build, x: number, y: number, z: number) {
  const body = mat("#d7a51e", { metal: 0.4 });
  b.box(DARK(), 3, 0.5, 1.9, x, y, z);
  const deck = new THREE.BoxGeometry(2.7, 0.5, 1.7);
  deck.rotateZ(-0.1);
  b.geo(body, deck, x, y + 1.05, z);
  const screen = new THREE.BoxGeometry(2.5, 0.06, 1.4);
  screen.rotateZ(-0.1);
  b.geo(GRATE(), screen, x, y + 1.33, z);
  for (const s of [-0.4, 0.4]) b.hcyl(RED(), 0.22, 1.3, x + s * 0.6, y + 1.72, z + s, "x", 12);
  for (const sx of [-1.2, 1.2]) for (const sz of [-0.8, 0.8]) b.cyl(RUBBER(), 0.12, 0.35, x + sx, y + 0.5, z + sz, 0.12, 8);
  b.box(STEEL(), 0.8, 1.1, 1.8, x - 1.75, y + 0.5, z);
}

/** Choke manifold skid: buffer tank, valves, gauges. About 5 m along x. */
export function chokeManifold(b: Build, x: number, y: number, z: number) {
  b.box(DARK(), 5.4, 0.3, 2.6, x, y, z);
  for (const k of [-0.8, 0, 0.8]) {
    b.hcyl(STEEL(), 0.11, 4.4, x, y + 1.2, z + k, "x", 10);
    b.valve(x - 1.5, y + 1.2, z + k, 0.14, "x", RED());
    b.valve(x - 0.5, y + 1.2, z + k, 0.14, "x", RED());
    if (k !== 0) b.hcyl(mat("#2f6f9a"), 0.26, 0.9, x + 0.8, y + 1.2, z + k, "x", 12);
  }
  b.hcyl(STEEL(), 0.2, 2.6, x - 2.2, y + 1.2, z, "z", 12);
  b.hcyl(STEEL(), 0.34, 2.6, x + 2, y + 1.2, z, "z", 14);
  for (const sx of [-2.2, 0, 2]) b.box(DARK(), 0.15, 1, 2.2, x + sx, y + 0.2, z);
  b.cyl(CHROME(), 0.2, 0.08, x - 2.2, y + 1.7, z, 0.2, 14);
  b.cyl(STEEL(), 0.05, 0.5, x - 2.2, y + 1.2, z);
}

/** Mud-gas separator ("gas buster"): tall vessel with a vent line. */
export function gasBuster(b: Build, x: number, y: number, z: number) {
  const m = mat("#c9c3b2", { metal: 0.4 });
  for (const [sx, sz] of [
    [-0.6, -0.6],
    [0.6, -0.6],
    [0, 0.8],
  ])
    b.rod(DARK(), [x + sx, y, z + sz], [x + sx * 0.8, y + 1.6, z + sz * 0.8], 0.08);
  b.cyl(m, 0.75, 4.8, x, y + 1.3, z, 0.75, 20);
  b.ball(m, 0.75, x, y + 6.1, z, 0.45, 18);
  b.ball(m, 0.75, x, y + 1.3, z, 0.45, 18);
  b.pipe(STEEL(), [[x, y + 6.2, z], [x, y + 9.5, z], [x + 1.6, y + 9.5, z]], 0.16);
  b.pipe(STEEL(), [[x + 0.7, y + 4.4, z], [x + 2.2, y + 4.4, z], [x + 2.2, y + 1.2, z]], 0.12);
}

/** BOP accumulator unit: rows of nitrogen bottles. */
export function accumulator(b: Build, x: number, y: number, z: number) {
  b.box(DARK(), 4.6, 0.3, 2, x, y, z);
  b.box(mat("#b8b9b2"), 1.2, 1.5, 1.8, x - 1.5, y + 0.3, z);
  for (let i = 0; i < 6; i++)
    for (const k of [-0.45, 0.25]) {
      b.cyl(RED(), 0.2, 1.35, x - 0.5 + i * 0.46, y + 0.35, z + k, 0.2, 12);
      b.ball(RED(), 0.2, x - 0.5 + i * 0.46, y + 1.7, z + k, 0.8, 10);
    }
  b.hcyl(STEEL(), 0.06, 3, x + 0.6, y + 0.5, z + 0.75, "x", 8);
}

/**
 * Surface BOP stack on its casing head. Origin at the bottom flange, about 8 m tall.
 * Rams (2 + 1), mud cross with choke and kill lines, annular, bell nipple and flow line.
 */
export function bopStack(flowTo: number) {
  const b = new Build();
  const red = mat("#b22d1a", { metal: 0.5, rough: 0.38 });
  const flange = (y: number, r = 0.78) => {
    b.cyl(STEEL(), r, 0.26, 0, y, 0, r, 26);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.cyl(DARK(), 0.05, 0.4, Math.cos(a) * r * 0.86, y - 0.07, Math.sin(a) * r * 0.86, 0.05, 6);
    }
  };
  // Casing head and spool with side outlets.
  b.cyl(STEEL(), 0.62, 1.1, 0, 0, 0, 0.62, 22);
  for (const s of [-1, 1]) b.valve(s * 1.05, 0.55, 0, 0.13, "x", STEEL(), "front");
  flange(1.1);
  const ram = (y: number, bonnets: number) => {
    b.cyl(red, 0.66, 0.3, 0, y, 0, 0.66, 22);
    b.box(red, 1.5, 0.95, 1.25, 0, y + 0.25, 0);
    for (const s of [-1, 1]) {
      b.box(red, 0.55, 0.85, 1.05, s * 1.02, y + 0.3, 0);
      for (const ky of [0.15, 0.7]) for (const kz of [-0.4, 0.4]) b.hcyl(DARK(), 0.06, 0.14, s * 1.36, y + 0.3 + ky, kz, "x", 6);
      b.hcyl(red, 0.3, 0.95, s * 1.75, y + 0.73, 0, "x", 18);
      b.hcyl(STEEL(), 0.33, 0.12, s * 2.25, y + 0.73, 0, "x", 18);
      b.hcyl(CHROME(), 0.07, bonnets, s * (2.3 + bonnets / 2), y + 0.73, 0, "x", 8);
      b.pipe(RUBBER(), [[s * 1.6, y + 0.95, 0.3], [s * 1.6, y + 1.15, 0.75], [s * 0.9, y + 1.15, 0.95]], 0.035, 5);
    }
  };
  ram(1.36, 0.5);
  flange(2.6);
  // Drilling spool with choke and kill outlets.
  b.cyl(STEEL(), 0.55, 0.9, 0, 2.86, 0, 0.55, 20);
  for (const s of [-1, 1]) {
    b.valve(s * 1.05, 3.3, 0, 0.16, "x", RED(), "front");
    b.valve(s * 1.95, 3.3, 0, 0.16, "x", RED(), "front");
  }
  b.pipe(STEEL(), [[2.3, 3.3, 0], [3.4, 3.3, 0], [3.4, 0.4, -1.5]], 0.1);
  b.pipe(STEEL(), [[-2.3, 3.3, 0], [-3.2, 3.3, 0], [-3.2, 0.4, -1.5]], 0.08);
  flange(3.76);
  ram(4.02, 0.5);
  ram(5.02, 0.5);
  flange(6.26);
  // Annular preventer.
  b.lathe(red, [[0.72, 0], [1.05, 0.12], [1.14, 0.5], [1.14, 0.95], [0.98, 1.25], [0.98, 1.42], [0.66, 1.6], [0.5, 1.62]], 0, 6.5, 0, 30);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.cyl(DARK(), 0.06, 0.16, Math.cos(a) * 0.82, 7.98, Math.sin(a) * 0.82, 0.06, 6);
  }
  // Bell nipple and flow line to the shakers.
  b.cyl(mat("#7a8086", { metal: 0.6 }), 0.5, 1.9, 0, 8.05, 0, 0.62, 20);
  void flowTo;
  return b.done();
}

/** Subsea BOP and lower marine riser package inside a guide frame. Base at y = 0, about 15 tall. */
export function subseaBop() {
  const b = new Build();
  const red = mat("#b22d1a", { metal: 0.45, rough: 0.4 });
  const frame = YELLOW();
  const w = 3.1;
  const post: [number, number][] = [
    [-w, -w],
    [w, -w],
    [w, w],
    [-w, w],
  ];
  for (const [x, z] of post) {
    b.rod(frame, [x, 0, z], [x, 14.2, z], 0.2, 10);
    b.cyl(frame, 0.45, 1, x, -0.6, z, 0.24, 12);
  }
  for (const y of [0.4, 5.2, 9.8, 14])
    for (let k = 0; k < 4; k++) {
      const a = post[k];
      const c = post[(k + 1) % 4];
      b.beam(frame, [a[0], y, a[1]], [c[0], y, c[1]], 0.26);
      if (y < 14 && k !== 2) b.beam(frame, [a[0], y, a[1]], [c[0], y + 4.5, c[1]], 0.16);
    }
  // Wellhead connector, four ram cavities, two annulars, riser connector.
  b.cyl(STEEL(), 1.15, 1.2, 0, 0.1, 0, 1.15, 26);
  for (let i = 0; i < 4; i++) {
    const y = 1.5 + i * 1.75;
    b.box(red, 2, 1.35, 1.7, 0, y, 0);
    for (const s of [-1, 1]) {
      b.hcyl(red, 0.5, 1.1, s * 1.55, y + 0.68, 0, "x", 20);
      b.hcyl(STEEL(), 0.55, 0.18, s * 2.15, y + 0.68, 0, "x", 20);
    }
    b.cyl(STEEL(), 0.95, 0.25, 0, y + 1.4, 0, 0.95, 24);
  }
  for (const y of [8.6, 11]) b.lathe(red, [[0.95, 0], [1.45, 0.2], [1.5, 1.2], [1.2, 1.8], [0.8, 2.05]], 0, y, 0, 30);
  b.cyl(STEEL(), 0.8, 1.4, 0, 13.2, 0, 0.7, 22);
  // Control pods, choke and kill lines, accumulator bottles.
  for (const s of [-1, 1]) {
    b.box(s < 0 ? mat("#2c5d8f") : mat("#d7a51e"), 1.1, 2.6, 1.2, s * 2.1, 10.2, -1.9);
    b.pipe(STEEL(), [[s * 1.9, 14.4, 1.6], [s * 1.9, 3.2, 1.6], [s * 0.9, 3.2, 0.6]], 0.14);
    for (let k = 0; k < 4; k++) {
      b.cyl(mat("#8e9499"), 0.26, 2.2, s * 2.5, 1.1, -2.1 + k * 0.62, 0.26, 12);
      b.ball(mat("#8e9499"), 0.26, s * 2.5, 3.3, -2.1 + k * 0.62, 0.7, 10);
    }
  }
  return b.done();
}
