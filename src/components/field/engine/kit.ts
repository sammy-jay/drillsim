import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { EQUIP_EVENT } from "@/lib/field/equipment";

/* Small toolkit for building the scene out of primitives. 1 unit ≈ 1 m at the surface. */

export const C = {
  rigRed: "#b8322a",
  orange: "#e06a1f",
  yellow: "#efb422",
  white: "#e9e8e2",
  steel: "#9aa1a9",
  darkSteel: "#4b5158",
  blue: "#2c5d8f",
  green: "#3f7a46",
  dark: "#24272b",
  concrete: "#8c8a84",
  gravel: "#9b8f7b",
  hull: "#2f3a45",
  hullRed: "#8e2f26",
};

const cache = new Map<string, THREE.MeshStandardMaterial>();

type MatOpts = { metal?: number; rough?: number; emissive?: string; ei?: number; opacity?: number };

/** Shared material. Do not mutate the result; use `fresh` for animated materials. */
export function mat(color: string, o: MatOpts = {}) {
  const key = `${color}|${o.metal ?? 0.35}|${o.rough ?? 0.6}|${o.emissive ?? ""}|${o.ei ?? 0}|${o.opacity ?? 1}`;
  let m = cache.get(key);
  if (!m) {
    m = fresh(color, o);
    cache.set(key, m);
  }
  return m;
}

export function fresh(color: string, o: MatOpts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    metalness: o.metal ?? 0.35,
    roughness: o.rough ?? 0.6,
    emissiveIntensity: o.ei ?? 0,
    transparent: o.opacity !== undefined && o.opacity < 1,
    opacity: o.opacity ?? 1,
  });
  if (o.emissive) m.emissive.set(o.emissive);
  else if (!m.transparent) weather(m);
  return m;
}

/*
 * Site wear: uneven dirt, rain streaks and a little rust, computed from the local position so
 * every painted surface breaks up without textures or UVs.
 */
const WEAR_FN = /* glsl */ `
varying vec3 vGp;
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

export function weather(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGp = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${WEAR_FN}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float gWear = gNoise(vGp * 0.45) * 0.55 + gNoise(vGp * 2.6) * 0.3 + gNoise(vec3(vGp.x * 3.4, vGp.y * 0.25, vGp.z * 3.4)) * 0.35;
        diffuseColor.rgb *= mix(1.1, 0.66, smoothstep(0.25, 0.95, gWear));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.11, 0.06), smoothstep(0.74, 0.92, gNoise(vGp * 1.7 + 11.0)) * 0.28);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (gWear - 0.5) * 0.3, 0.06, 1.0);");
  };
  m.customProgramCacheKey = () => "wear";
  return m;
}

function shadow<T extends THREE.Mesh>(m: T) {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Box with its base at y. */
export function B(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  mesh.position.set(x, y + h / 2, z);
  return mesh;
}

/** Vertical cylinder with its base at y. */
export function Cy(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, rTop = r, seg = 20) {
  const mesh = shadow(new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, h, seg), m));
  mesh.position.set(x, y + h / 2, z);
  return mesh;
}

/** Horizontal cylinder centred at (x, y, z), lying along the x or z axis. */
export function Hc(r: number, len: number, m: THREE.Material, x: number, y: number, z: number, axis: "x" | "z" = "x", seg = 20) {
  const mesh = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m));
  mesh.position.set(x, y, z);
  if (axis === "x") mesh.rotation.z = Math.PI / 2;
  else mesh.rotation.x = Math.PI / 2;
  return mesh;
}

/** Capped horizontal vessel (separator, tank car). */
export function vessel(r: number, len: number, m: THREE.Material, x: number, y: number, z: number, axis: "x" | "z" = "x") {
  const g = new THREE.Group();
  g.add(Hc(r, len, m, 0, 0, 0, axis));
  const cap = new THREE.SphereGeometry(r, 20, 12);
  const a = shadow(new THREE.Mesh(cap, m));
  const b = shadow(new THREE.Mesh(cap, m));
  if (axis === "x") {
    a.position.x = len / 2;
    b.position.x = -len / 2;
  } else {
    a.position.z = len / 2;
    b.position.z = -len / 2;
  }
  g.add(a, b);
  g.position.set(x, y, z);
  return g;
}

/** A beam geometry from a to b. */
export function beamGeo(a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.BoxGeometry(t, len, t);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/**
 * Four-legged lattice tower (derrick, mast, jacket leg) as one merged mesh.
 * Base at y = 0, centred on x/z.
 */
export function lattice(baseW: number, topW: number, height: number, bays: number, m: THREE.Material, t = 0.35, open: "none" | "front" = "none") {
  const geos: THREE.BufferGeometry[] = [];
  const corner = (y: number, sx: number, sz: number) => {
    const w = baseW + (topW - baseW) * (y / height);
    return new THREE.Vector3((sx * w) / 2, y, (sz * w) / 2);
  };
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of corners) geos.push(beamGeo(corner(0, sx, sz), corner(height, sx, sz), t * 1.6));
  for (let i = 0; i <= bays; i++) {
    const y = (height * i) / bays;
    for (let k = 0; k < 4; k++) {
      if (open === "front" && k === 2 && i < 2) continue;
      const [ax, az] = corners[k];
      const [bx, bz] = corners[(k + 1) % 4];
      geos.push(beamGeo(corner(y, ax, az), corner(y, bx, bz), t));
      if (i < bays) {
        const y2 = (height * (i + 1)) / bays;
        geos.push(beamGeo(corner(y, ax, az), corner(y2, bx, bz), t * 0.8));
      }
    }
  }
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  return shadow(new THREE.Mesh(merged, m));
}

/** Triangular lattice leg for jack-ups. */
export function triLeg(w: number, height: number, bays: number, m: THREE.Material, t = 0.5) {
  const geos: THREE.BufferGeometry[] = [];
  const pts = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    return [Math.cos(a) * w * 0.577, Math.sin(a) * w * 0.577] as const;
  });
  for (const [x, z] of pts) geos.push(beamGeo(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, height, z), t * 1.8));
  for (let i = 0; i < bays; i++) {
    const y = (height * i) / bays;
    const y2 = (height * (i + 1)) / bays;
    for (let k = 0; k < 3; k++) {
      const [ax, az] = pts[k];
      const [bx, bz] = pts[(k + 1) % 3];
      geos.push(beamGeo(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, bz), t));
      geos.push(beamGeo(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y2, bz), t * 0.8));
    }
  }
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  return shadow(new THREE.Mesh(merged, m));
}

/** A ship-like hull: box with a pointed bow, extruded along x. */
export function hullGeo(len: number, beam: number, depth: number, bow = 0.18) {
  const s = new THREE.Shape();
  const L = len / 2;
  const W = beam / 2;
  s.moveTo(-L, -W);
  s.lineTo(L - len * bow, -W);
  s.quadraticCurveTo(L, -W * 0.6, L, 0);
  s.quadraticCurveTo(L, W * 0.6, L - len * bow, W);
  s.lineTo(-L, W);
  s.lineTo(-L, -W);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */


export function openEquip(id: string) {
  window.dispatchEvent(new CustomEvent(EQUIP_EVENT, { detail: { id } }));
}

const TONES = {
  default: "rgba(12,14,18,0.72); color:#f2f1ec; border:1px solid rgba(255,255,255,0.14)",
  accent: "rgba(255,122,51,0.85); color:#160a03; border:1px solid rgba(255,190,150,0.6)",
  geo: "rgba(10,12,16,0.55); color:#e9e3d1; border:1px solid rgba(255,255,255,0.10)",
  warn: "rgba(208,59,59,0.9); color:#fff; border:1px solid rgba(255,180,180,0.6)",
  tool: "rgba(14,18,24,0.62); color:#e6edf2; border:1px solid rgba(140,200,255,0.22)",
} as const;
export type LabelTone = keyof typeof TONES;

/**
 * Screen-space label. With `equip` it becomes a button that opens that entry of the
 * equipment guide.
 */
export function label(text: string, tone: LabelTone = "default", equip?: string) {
  const div = document.createElement("div");
  div.style.cssText = `background:${TONES[tone]}; padding:2px 7px; border-radius:6px; font: 600 ${tone === "tool" ? 10.5 : 11}px/1.4 var(--font-geist-sans), system-ui, sans-serif; letter-spacing:0.02em; white-space:nowrap; pointer-events:none; backdrop-filter: blur(4px);`;
  if (equip) {
    div.className = "field-equip-label";
    div.dataset.equip = equip;
    div.setAttribute("role", "button");
    div.title = `About ${text}`;
    div.style.pointerEvents = "auto";
    div.style.cursor = "pointer";
    div.style.display = "inline-flex";
    div.style.alignItems = "center";
    div.style.gap = "5px";
    const dot = document.createElement("span");
    dot.textContent = "i";
    dot.style.cssText = "display:inline-grid; place-items:center; width:12px; height:12px; border-radius:99px; font: 700 8.5px/1 ui-serif, Georgia, serif; font-style:italic; background:rgba(255,255,255,0.16);";
    if (tone === "accent") dot.style.background = "rgba(0,0,0,0.18)";
    div.append(dot, document.createTextNode(text));
    // Clicks must not reach the orbit controls underneath.
    div.addEventListener("pointerdown", (e) => e.stopPropagation());
    div.addEventListener("click", (e) => {
      e.stopPropagation();
      openEquip(equip);
    });
  } else div.textContent = text;
  const obj = new CSS2DObject(div);
  obj.userData.label = true;
  if (equip) obj.userData.equip = equip;
  return obj;
}

/** Label-distance tiers (scene units from the camera). */
export const NEAR = 95;
export const MID = 260;
export const FAR = 700;

export type TagOpts = {
  /** Pick radius around the anchor, scene units. */
  r?: number;
  /** Label shown when the camera is closer than this. */
  range?: number;
  /** Label height above the anchor. */
  ly?: number;
  tone?: LabelTone;
};

/**
 * Invisible anchor for a piece of equipment: clicking the scene near it opens its guide
 * entry. With `name` it also carries a clickable label that fades in by distance.
 */
export function tag(parent: THREE.Object3D, id: string, name: string | null, x: number, y: number, z: number, o: TagOpts = {}) {
  const a = new THREE.Object3D();
  a.position.set(x, y, z);
  a.userData.equip = id;
  a.userData.r = o.r ?? 4;
  if (name) {
    const l = label(name, o.tone ?? "tool", id);
    l.position.y = o.ly ?? 0;
    l.userData.range = o.range ?? NEAR;
    l.userData.own = true;
    a.add(l);
  }
  parent.add(a);
  return a;
}

/** Soft ring sprite that marks the selected piece of equipment. */
export function selectionRing() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.strokeStyle = "rgba(255,170,110,0.35)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,200,160,1)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  // Four corner ticks, like a viewfinder.
  ctx.lineWidth = 4;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    ctx.lineTo(64 + Math.cos(a) * 63, 64 + Math.sin(a) * 63);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, color: "#ffb27a", transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const sp = new THREE.Sprite(m);
  sp.renderOrder = 999;
  sp.visible = false;
  sp.userData.noAO = true;
  return sp;
}

/* ------------------------------------------------------------------ */
/* Sprites & particles                                                 */
/* ------------------------------------------------------------------ */

let softSprite: THREE.Texture | null = null;
export function spriteTexture() {
  if (softSprite) return softSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.65)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  softSprite = new THREE.CanvasTexture(c);
  softSprite.colorSpace = THREE.SRGBColorSpace;
  return softSprite;
}

/** Additive glow sprite (lamp halo, beacon, hot bit). */
export function halo(color: string, size: number, opacity = 0) {
  const m = new THREE.SpriteMaterial({ map: spriteTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const sp = new THREE.Sprite(m);
  sp.scale.setScalar(size);
  return sp;
}

/** Flame for flare stacks and well-test burners. */
export class Flame {
  readonly object = new THREE.Group();
  readonly light: THREE.PointLight;
  intensity = 0;
  private points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private n: number;
  private scale: number;
  /** Horizontal direction the flame leans (wind / boom). */
  lean = new THREE.Vector3(0.35, 0, 0.1);

  constructor(n = 260, scale = 1) {
    this.n = n;
    this.scale = scale;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n).map(() => Math.random());
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.PointsMaterial({
      size: 3.2 * scale,
      map: spriteTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.light = new THREE.PointLight("#ff8a3d", 0, 160 * scale, 1.6);
    this.light.position.y = 3 * scale;
    this.object.add(this.points, this.light);
  }

  update(dt: number) {
    const k = this.intensity;
    this.points.visible = k > 0.01;
    this.light.intensity = k > 0.01 ? (900 + Math.random() * 400) * k * this.scale : 0;
    if (!this.points.visible) return;
    const s = this.scale * (0.5 + 0.7 * k);
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt * (1.1 + Math.random() * 0.6);
      const i3 = i * 3;
      if (this.life[i] >= 1) {
        this.life[i] = 0;
        this.pos[i3] = (Math.random() - 0.5) * 0.8 * s;
        this.pos[i3 + 1] = 0;
        this.pos[i3 + 2] = (Math.random() - 0.5) * 0.8 * s;
        this.vel[i3] = (Math.random() - 0.5) * 2 * s + this.lean.x * 6 * s;
        this.vel[i3 + 1] = (9 + Math.random() * 7) * s;
        this.vel[i3 + 2] = (Math.random() - 0.5) * 2 * s + this.lean.z * 6 * s;
      }
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const L = this.life[i];
      const fade = Math.max(0, 1 - L) * k;
      this.col[i3] = 1 * fade;
      this.col[i3 + 1] = (0.85 - L * 0.65) * fade;
      this.col[i3 + 2] = Math.max(0, 0.35 - L) * fade;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/** Points that flow along a path parameterised 0..1 (mud, crude, gas). */
export class Stream {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private phase: Float32Array;
  private n: number;
  speed = 0.15;
  active = true;
  color = new THREE.Color("#4aa3ff");
  color2: THREE.Color | null = null;
  mix = 0;

  constructor(n: number, size = 1.4, private path: (u: number, i: number, out: THREE.Vector3) => void = () => {}) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.phase = new Float32Array(n).map((_, i) => i / n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.PointsMaterial({ size, map: spriteTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  setPath(path: (u: number, i: number, out: THREE.Vector3) => void) {
    this.path = path;
  }

  update(dt: number) {
    this.points.visible = this.active;
    if (!this.active) return;
    const v = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      this.phase[i] = (this.phase[i] + dt * this.speed) % 1;
      this.path(this.phase[i], i, v);
      this.pos[i * 3] = v.x;
      this.pos[i * 3 + 1] = v.y;
      this.pos[i * 3 + 2] = v.z;
      const c = this.color2 && (i % 100) / 100 < this.mix ? this.color2 : this.color;
      this.col[i * 3] = c.r;
      this.col[i * 3 + 1] = c.g;
      this.col[i * 3 + 2] = c.b;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Animation helpers                                                   */
/* ------------------------------------------------------------------ */

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
/** Remap a 0..1 progress into a sub-window [a, b]. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp01(x);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Pop-in visibility for a group: scales from 0 at `at` to 1 shortly after. */
export function popIn(obj: THREE.Object3D, p: number, at: number, span = 0.12) {
  const k = seg(p, at, at + span);
  obj.visible = k > 0;
  const s = k > 0 ? Math.max(0.001, easeOutBack(k)) : 0.001;
  obj.scale.setScalar(s);
}

/** Deterministic pseudo-random generator. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else if (m && !Array.from(cache.values()).includes(m as THREE.MeshStandardMaterial)) m.dispose();
    if (o instanceof CSS2DObject) o.element.remove();
  });
}
