import * as THREE from "three";
import { FORMATIONS, FOLD_SIGMA, RESERVOIR, foldAmp, horizonDepth, type Env } from "@/lib/field/model";
import { FT_U } from "@/lib/field/wells";
import { groundMaterial, scatter } from "./ground";
import { label, rng } from "./kit";

/*
 * The ground (or seabed) and a cutaway "pit" in front of the well. The back wall of the
 * pit is a cross-section through the well at z = 0, painted with the geology. Depths are
 * compressed: DS scene units per foot below the mudline.
 */

export const DS = FT_U;
export const HALF = 320;
export const PIT = 320;
export const BOTTOM_FT = 10600;

export function seabedY(env: Env) {
  return env === "onshore" ? 0 : env === "shallow" ? -36.6 : -150;
}
export function yAt(env: Env, depthFt: number) {
  return seabedY(env) - depthFt * DS;
}

/* ------------------------------------------------------------------ */
/* Noise                                                               */
/* ------------------------------------------------------------------ */

function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Surfaces with a hole for the cutaway                                */
/* ------------------------------------------------------------------ */

type Hole = { x0: number; x1: number; z0: number; z1: number };
export const CUT: Hole = { x0: -HALF, x1: HALF, z0: 0, z1: PIT };

/**
 * Square grid in the XY plane (rotate the mesh -90° about X so local y = -world z),
 * with the triangles inside `hole` removed. Cell size divides the hole edges exactly.
 */
function holedGrid(size: number, cells: number, hole: Hole, height?: (x: number, z: number) => number) {
  const g = new THREE.PlaneGeometry(size, size, cells, cells);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getY(i);
    const h = height ? height(x, z) : 0;
    pos.setZ(i, h);
  }
  const index = g.index!;
  const keep: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cz = -(pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    if (cx > hole.x0 && cx < hole.x1 && cz > hole.z0 && cz < hole.z1) continue;
    keep.push(a, b, c);
  }
  g.setIndex(keep);
  g.computeVertexNormals();
  return g;
}

/** Full sheet of water: the shader opens it over the cutaway. */
export function oceanGeometry() {
  return new THREE.PlaneGeometry(12000, 12000);
}

function patchGeometry() {
  const g = new THREE.PlaneGeometry(CUT.x1 - CUT.x0, CUT.z1 - CUT.z0);
  g.rotateX(-Math.PI / 2);
  g.translate((CUT.x0 + CUT.x1) / 2, 0, (CUT.z0 + CUT.z1) / 2);
  return g;
}

/* ------------------------------------------------------------------ */
/* Geology textures                                                    */
/* ------------------------------------------------------------------ */

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Smooth tiling noise table: painting the section needs millions of samples. */
const NT = 256;
let table: Float32Array | null = null;
function noiseTable() {
  if (table) return table;
  const t = new Float32Array(NT * NT);
  for (let y = 0; y < NT; y++)
    for (let x = 0; x < NT; x++) {
      let s = 0;
      let amp = 0.5;
      for (let o = 0, f = 8; o < 4; o++, f *= 2, amp *= 0.5) {
        const u = (x / NT) * f;
        const v = (y / NT) * f;
        const xi = Math.floor(u);
        const yi = Math.floor(v);
        const a = u - xi;
        const b = v - yi;
        const k = (i: number, j: number) => hash((i % f) + o * 37, (j % f) + o * 91);
        const sx = a * a * (3 - 2 * a);
        const sy = b * b * (3 - 2 * b);
        s += amp * ((k(xi, yi) * (1 - sx) + k(xi + 1, yi) * sx) * (1 - sy) + (k(xi, yi + 1) * (1 - sx) + k(xi + 1, yi + 1) * sx) * sy);
      }
      t[y * NT + x] = s / 0.9375;
    }
  table = t;
  return t;
}

/**
 * Paints a vertical section. `rAt(col)` gives the horizontal distance from the crest for
 * each pixel column. Returns the rock canvas and a transparent fluids canvas.
 */
function paintSection(W: number, H: number, rAt: (col: number) => number) {
  const rock = document.createElement("canvas");
  rock.width = W;
  rock.height = H;
  const fl = document.createElement("canvas");
  fl.width = W;
  fl.height = H;
  const rctx = rock.getContext("2d")!;
  const fctx = fl.getContext("2d")!;
  const img = rctx.createImageData(W, H);
  const fimg = fctx.createImageData(W, H);
  const cols = FORMATIONS.map((f) => rgb(f.color));
  const tops = new Float32Array(FORMATIONS.length);
  const T = noiseTable();
  const n = (x: number, y: number) => T[((y | 0) & (NT - 1)) * NT + ((x | 0) & (NT - 1))];
  // Smoothly interpolated version for the broad shapes.
  const nb = (x: number, y: number) => {
    const a = x - Math.floor(x);
    const b = y - Math.floor(y);
    return (n(x, y) * (1 - a) + n(x + 1, y) * a) * (1 - b) + (n(x, y + 1) * (1 - a) + n(x + 1, y + 1) * a) * b;
  };
  const ftPx = BOTTOM_FT / H;
  // Everything is drawn in feet relative to the top of each layer, so bedding follows the fold.
  const across = (2 * HALF) / DS / W;

  for (let x = 0; x < W; x++) {
    const r = rAt(x);
    const xf = x * across;
    for (let k = 0; k < FORMATIONS.length; k++) tops[k] = FORMATIONS[k].top === 0 ? 0 : horizonDepth(FORMATIONS[k].top, r);
    let k = 0;
    for (let y = 0; y < H; y++) {
      const d = y * ftPx;
      while (k < FORMATIONS.length - 1 && d >= tops[k + 1]) k++;
      const f = FORMATIONS[k];
      const u = d - tops[k];
      const i = (y * W + x) * 4;
      // Broad beds tens to hundreds of feet thick, then thin laminae.
      const bed = nb(xf * 0.004, u * 0.085 + k * 50);
      const thin = n(xf * 0.012 + 90, u * 0.42);
      const blot = nb(xf * 0.045, u * 0.13 + 130);
      let v: number;
      let warm = 0;
      if (f.lith === "shale") v = 0.72 + bed * 0.36 + (thin - 0.5) * 0.5;
      else if (f.lith === "sand") {
        // Cross-bedded sandstone with rusty bands.
        const cross = n(xf * 0.03 + u * 0.12, u * 0.34 - xf * 0.012);
        v = 0.78 + bed * 0.26 + (cross - 0.5) * 0.3 + (blot - 0.5) * 0.14;
        warm = Math.max(0, bed - 0.58) * 1.5;
      } else if (f.lith === "lime") {
        // Massive pale beds split by thin marl partings and the odd vug.
        const q = (u / 170 + blot * 0.5 + bed * 0.8) % 1;
        const parting = q < 0.06 ? 0.2 * (1 - q / 0.06) : 0;
        v = 0.86 + blot * 0.24 + (thin - 0.5) * 0.14 - parting ;
      } else {
        v = 0.72 + blot * 0.42 + (bed - 0.5) * 0.3;
        warm = Math.max(0, blot - 0.55) * 0.8;
      }
      const edge = k > 0 && u < 26 ? 0.8 + (u / 26) * 0.2 : 1;
      v *= edge * (0.97 + hash(x * 0.37, y * 0.91) * 0.06);
      let [cr, cg, cb] = cols[k];
      if (k > 0 && u < ftPx) {
        // Blend the first pixel of a layer with the one above: no stair steps along the contact.
        const w = u / ftPx;
        const [pr, pg, pb] = cols[k - 1];
        cr = cr * w + pr * (1 - w);
        cg = cg * w + pg * (1 - w);
        cb = cb * w + pb * (1 - w);
      }
      img.data[i] = cr * v * (1 + warm * 0.25);
      img.data[i + 1] = cg * v * (1 - warm * 0.1);
      img.data[i + 2] = cb * v * (1 - warm * 0.35);
      img.data[i + 3] = 255;

      if (f.id === "reservoir") {
        let c = [60, 140, 255, 48];
        if (d < RESERVOIR.goc) c = [255, 92, 60, 165];
        else if (d < RESERVOIR.owc) c = [40, 200, 90, 160];
        if (Math.abs(d - RESERVOIR.owc) < 9 || Math.abs(d - RESERVOIR.goc) < 9) c[3] = 235;
        // Fluids fill the pores unevenly.
        fimg.data[i] = c[0];
        fimg.data[i + 1] = c[1];
        fimg.data[i + 2] = c[2];
        fimg.data[i + 3] = c[3] * (0.75 + blot * 0.5);
      }
    }
  }
  rctx.putImageData(img, 0, 0);
  fctx.putImageData(fimg, 0, 0);
  return { rock, fluids: fl };
}

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function unknownTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 272;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const v = 30 + fbm(x * 0.02, y * 0.08) * 50 + hash(x, y) * 30 + Math.sin(y * 0.6 + fbm(x * 0.01, y * 0.01) * 8) * 10;
      const i = (y * c.width + x) * 4;
      img.data[i] = v * 0.85;
      img.data[i + 1] = v * 0.9;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = "rgba(200,210,220,0.55)";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SUBSURFACE NOT YET IMAGED", c.width / 2, 70);
  return texture(c);
}

/** Fine bedding and grain on the section face, so the rock stays sharp close to the bit. */
function rockDetail(m: THREE.MeshStandardMaterial, w: number, h: number) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
float rHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rNoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), f.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
{
  vec2 q = vMapUv * vec2(${w.toFixed(1)}, ${h.toFixed(1)});
  float px = length(fwidth(q));
  float bed = rNoise(vec2(q.x * 0.05, q.y * 2.2)) * 0.6 + rNoise(vec2(q.x * 0.16, q.y * 6.5)) * 0.4;
  float grain = rNoise(q * 9.0) * 0.6 + rNoise(q * 23.0) * 0.4;
  float pebble = smoothstep(0.7, 0.86, rNoise(q * vec2(2.6, 4.2))) * 0.16;
  float near = 1.0 - smoothstep(0.1, 0.6, px);
  float mid = 1.0 - smoothstep(0.4, 2.4, px);
  diffuseColor.rgb *= 1.0 + (bed - 0.5) * 0.5 * mid + ((grain - 0.5) * 0.5 - pebble) * near;
}`,
      );
  };
}

/* ------------------------------------------------------------------ */
/* Earth                                                               */
/* ------------------------------------------------------------------ */

export type Earth = {
  group: THREE.Group;
  /** Surface pieces whose opacity follows x-ray mode. */
  patch: THREE.Mesh;
  ground: THREE.Mesh | null;
  seabed: THREE.Mesh | null;
  faceUnknown: THREE.MeshBasicMaterial;
  fluids: THREE.MeshBasicMaterial;
  walls: THREE.MeshStandardMaterial[];
  /** Section materials that glow faintly at night so the geology stays readable. */
  rock: THREE.MeshStandardMaterial[];
  water: THREE.MeshBasicMaterial[];
  horizons: { mesh: THREE.Mesh; m: THREE.Material & { opacity: number }; isRes: boolean }[];
  closure: THREE.Line;
  coning: THREE.Mesh;
  labels: THREE.Object3D[];
  trees: THREE.Object3D | null;
  road: THREE.Mesh | null;
};

export function buildEarth(env: Env): Earth {
  const group = new THREE.Group();
  const top = seabedY(env);
  const bottom = yAt(env, BOTTOM_FT);
  const H = top - bottom;
  const labels: THREE.Object3D[] = [];

  // Surface: onshore ground, or seabed offshore.
  let ground: THREE.Mesh | null = null;
  let seabed: THREE.Mesh | null = null;
  let trees: THREE.Object3D | null = null;
  let road: THREE.Mesh | null = null;
  if (env === "onshore") {
    const geo = holedGrid(
      7200,
      180,
      CUT,
      (x, z) => {
        const dist = Math.hypot(x, z);
        const far = THREE.MathUtils.smoothstep(dist, 520, 2600);
        return (fbm(x * 0.0016 + 3, z * 0.0016) - 0.45) * 260 * far + (fbm(x * 0.03, z * 0.03) - 0.5) * 0.8;
      },
    );
    ground = new THREE.Mesh(geo, groundMaterial("savanna"));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    road = new THREE.Mesh(new THREE.PlaneGeometry(2400, 9), new THREE.MeshStandardMaterial({ color: "#a98a63", roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(-1260, 0.06, -70);
    road.receiveShadow = true;
    group.add(road);
    trees = buildTrees();
    group.add(trees);
    group.add(scatter(5, 5200, { x0: -460, x1: 460, z0: -420, z1: 0 }, (x, z) => !(x > -90 && x < 390 && z > -250) && Math.abs(z + 70) > 7));
  } else {
    const geo = holedGrid(
      7200,
      180,
      CUT,
      (x, z) => (fbm(x * 0.01, z * 0.01) - 0.5) * 2.4,
    );
    seabed = new THREE.Mesh(geo, groundMaterial(env === "deep" ? "deep" : "shelf"));
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = top;
    seabed.receiveShadow = true;
    group.add(seabed);
  }

  // Patch over the cutaway: opaque normally, ghosted in x-ray mode.
  const patchMat = groundMaterial(env === "onshore" ? "savanna" : env === "deep" ? "deep" : "shelf", { transparent: true, opacity: 1 });
  const patch = new THREE.Mesh(patchGeometry(), patchMat);
  patch.position.y = top + 0.02;
  patch.receiveShadow = true;
  group.add(patch);

  if (env === "onshore") {
    // Vegetation over the cutaway disappears with it.
    const tufts = scatter(6, 4200, { x0: -300, x1: 300, z0: 14, z1: 300 }, () => true);
    tufts.name = "tufts";
    patch.add(tufts);
  }

  // Cross-section walls.
  const face = paintSection(2048, 1088, (col) => Math.abs((col / 2047) * 2 * HALF - HALF));
  const side = paintSection(512, 544, (col) => Math.hypot(HALF, (col / 511) * PIT));
  const front = paintSection(1024, 544, (col) => Math.hypot((col / 1023) * 2 * HALF - HALF, PIT));

  const faceTex = texture(face.rock);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.92, metalness: 0 });
  rockDetail(faceMat, 2 * HALF, H);
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, H), faceMat);
  faceMesh.position.set(0, top - H / 2, 0);
  group.add(faceMesh);

  const faceUnknown = new THREE.MeshBasicMaterial({ map: unknownTexture(), transparent: true, opacity: 1, depthWrite: false });
  const unk = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, H), faceUnknown);
  unk.position.set(0, top - H / 2, 0.15);
  unk.renderOrder = 2;
  group.add(unk);

  const fluids = new THREE.MeshBasicMaterial({ map: texture(face.fluids), transparent: true, opacity: 0, depthWrite: false });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, H), fluids);
  fl.position.set(0, top - H / 2, 0.1);
  fl.renderOrder = 1;
  group.add(fl);

  const walls: THREE.MeshStandardMaterial[] = [];
  const sideTex = texture(side.rock);
  for (const sx of [-1, 1]) {
    const m = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.95, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(PIT, H), m);
    w.rotation.y = sx * -Math.PI / 2;
    w.position.set(sx * HALF, top - H / 2, PIT / 2);
    if (sx === -1) {
      // Mirror so the crest side meets the face.
      m.map = sideTex.clone();
      m.map.wrapS = THREE.RepeatWrapping;
      m.map.repeat.x = -1;
      m.map.needsUpdate = true;
    }
    walls.push(m);
    group.add(w);
  }
  const frontMat = new THREE.MeshStandardMaterial({ map: texture(front.rock), roughness: 0.95, transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false });
  const fw = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, H), frontMat);
  fw.position.set(0, top - H / 2, PIT);
  walls.push(frontMat);
  group.add(fw);
  const bottomMat = new THREE.MeshStandardMaterial({ color: "#2b2d31", roughness: 1, transparent: true, opacity: 0 });
  const bw = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, PIT), bottomMat);
  bw.rotation.x = -Math.PI / 2;
  bw.position.set(0, bottom, PIT / 2);
  walls.push(bottomMat);
  group.add(bw);

  // Water column on the cutaway, offshore.
  const water: THREE.MeshBasicMaterial[] = [];
  if (env !== "onshore") {
    const wm = new THREE.MeshBasicMaterial({ color: "#1d5e86", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, -top), wm);
    wf.position.set(0, top / 2, 0);
    group.add(wf);
    water.push(wm);
    for (const sx of [-1, 1]) {
      const m = wm.clone();
      const w = new THREE.Mesh(new THREE.PlaneGeometry(PIT, -top), m);
      w.rotation.y = Math.PI / 2;
      w.position.set(sx * HALF, top / 2, PIT / 2);
      group.add(w);
      water.push(m);
    }
    const bl = label(env === "deep" ? "Seabed · 4,500 ft water (compressed)" : "Seabed · 120 ft water", "geo");
    bl.position.set(-HALF + 110, top + 6, 2);
    labels.push(bl);
    group.add(bl);
  }

  // Formation labels on the face.
  for (const f of FORMATIONS) {
    const mid = (f.top + Math.min(f.base, BOTTOM_FT)) / 2;
    const r = HALF - 70;
    const l = label(f.name, "geo");
    l.position.set(-r, yAt(env, horizonDepth(mid, r)), 2);
    labels.push(l);
    group.add(l);
  }

  // Mapped horizons behind the face (revealed by interpretation).
  const horizons: Earth["horizons"] = [];
  for (const f of FORMATIONS) {
    if (f.top === 0) continue;
    const isRes = f.id === "reservoir";
    const g = new THREE.PlaneGeometry(2 * HALF, PIT, 48, 24);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, PIT / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = isRes ? new Float32Array(pos.count * 3) : null;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      const d = horizonDepth(f.top, r);
      pos.setY(i, yAt(env, d));
      if (colors) {
        const c = d < RESERVOIR.goc ? new THREE.Color("#ff6a3d") : d < RESERVOIR.owc ? new THREE.Color("#35e07a") : new THREE.Color("#3a7bd5");
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
    }
    if (colors) g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const m = isRes
      ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
      : new THREE.MeshStandardMaterial({ color: f.color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, roughness: 0.7, wireframe: false });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 3;
    group.add(mesh);
    horizons.push({ mesh, m, isRes });
  }

  // Closure outline: where the top reservoir crosses the oil-water contact.
  const amp = foldAmp(RESERVOIR.top);
  const rc = FOLD_SIGMA * Math.sqrt(-2 * Math.log(1 - (RESERVOIR.owc - RESERVOIR.top) / amp));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI;
    pts.push(new THREE.Vector3(Math.cos(a) * rc, yAt(env, RESERVOIR.owc) + 0.5, Math.sin(a) * rc));
  }
  const closure = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#7dffb0", transparent: true, opacity: 0 }));
  group.add(closure);

  // Water cone that rises toward the perforations as the field depletes.
  const coneShape = new THREE.Shape();
  coneShape.moveTo(-60, 0);
  coneShape.quadraticCurveTo(-8, 0.25, 0, 1);
  coneShape.quadraticCurveTo(8, 0.25, 60, 0);
  coneShape.lineTo(-60, 0);
  const coning = new THREE.Mesh(new THREE.ShapeGeometry(coneShape, 24), new THREE.MeshBasicMaterial({ color: "#3a8bff", transparent: true, opacity: 0.75, depthWrite: false }));
  coning.position.set(0, yAt(env, RESERVOIR.owc), 0.3);
  coning.scale.y = 0.001;
  coning.renderOrder = 4;
  group.add(coning);

  const rock = [faceMat];
  for (const m of walls) {
    if (!m.map) continue;
    m.emissiveMap = m.map;
    m.emissive.set("#ffffff");
    m.emissiveIntensity = 0;
    rock.push(m);
  }
  return { group, patch, ground, seabed, faceUnknown, fluids, walls, rock, water, horizons, closure, coning, labels, trees, road };
}

function buildTrees() {
  const g = new THREE.Group();
  const r = rng(7);
  const n = 420;
  const canopy = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshStandardMaterial({ color: "#566b33", roughness: 0.9 }), n);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.4, 1, 6), new THREE.MeshStandardMaterial({ color: "#5a4632", roughness: 1 }), n);
  const m = new THREE.Matrix4();
  let i = 0;
  while (i < n) {
    const a = r() * Math.PI * 2;
    const d = 300 + Math.pow(r(), 0.7) * 2200;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (Math.abs(z + 70) < 25 && x < 0) continue;
    if (x > -40 && x < 360 && z > -230 && z < 340) continue;
    const s = 0.7 + r() * 0.9;
    const h = 5 * s;
    const y = (fbm(x * 0.0016 + 3, z * 0.0016) - 0.45) * 260 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 520, 2600);
    m.compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
    trunk.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + h + 0.6 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), new THREE.Vector3(5.5 * s, 1.4 * s, 4.5 * s));
    canopy.setMatrixAt(i, m);
    i++;
  }
  canopy.castShadow = trunk.castShadow = true;
  g.add(trunk, canopy);
  return g;
}
