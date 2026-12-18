import * as THREE from "three";
import { FORMATIONS, FOLD_SIGMA, RESERVOIR, SECTIONS, foldAmp, horizonDepth, type Env } from "@/lib/field/model";
import { B, C, Stream, fresh, halo, label, mat, rng } from "./kit";

/*
 * The ground (or seabed) and a cutaway "pit" in front of the well. The back wall of the
 * pit is a cross-section through the well at z = 0, painted with the geology. Depths are
 * compressed: DS scene units per foot below the mudline.
 */

export const DS = 0.032;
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
function holedGrid(size: number, cells: number, hole: Hole, height?: (x: number, z: number) => number, color?: (x: number, z: number, h: number) => THREE.Color) {
  const g = new THREE.PlaneGeometry(size, size, cells, cells);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const cols = color ? new Float32Array(pos.count * 3) : null;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getY(i);
    const h = height ? height(x, z) : 0;
    pos.setZ(i, h);
    if (cols && color) {
      const c = color(x, z, h);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
  }
  if (cols) g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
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

export function oceanGeometry() {
  return holedGrid(12000, 300, CUT);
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
  const c = new THREE.Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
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
  const ft = (py: number) => (py / H) * BOTTOM_FT;
  const tops = new Float32Array(FORMATIONS.length);

  for (let x = 0; x < W; x++) {
    const r = rAt(x);
    for (let k = 0; k < FORMATIONS.length; k++) tops[k] = FORMATIONS[k].top === 0 ? 0 : horizonDepth(FORMATIONS[k].top, r);
    let k = 0;
    for (let y = 0; y < H; y++) {
      const d = ft(y);
      while (k < FORMATIONS.length - 1 && d >= tops[k + 1]) k++;
      const f = FORMATIONS[k];
      const topPx = (tops[k] / BOTTOM_FT) * H;
      const yy = Math.floor(y - topPx);
      let [cr, cg, cb] = cols[k];
      const n = (hash(x * 0.37, y * 0.91) - 0.5) * 18;
      let dark = 0;
      if (yy <= 1 && k > 0) dark = 55;
      else if (f.lith === "shale") dark = yy % 6 === 0 ? 26 : 0;
      else if (f.lith === "sand") dark = hash(x, y) > 0.94 ? 45 : 0;
      else if (f.lith === "lime") {
        const row = Math.floor(yy / 9);
        dark = yy % 9 === 0 || (x + (row % 2) * 8) % 16 === 0 ? 34 : 0;
      } else dark = hash(x * 3.1, y * 1.7) > 0.9 ? 25 : 0;
      cr = cr + n - dark;
      cg = cg + n - dark;
      cb = cb + n - dark;
      const i = (y * W + x) * 4;
      img.data[i] = cr;
      img.data[i + 1] = cg;
      img.data[i + 2] = cb;
      img.data[i + 3] = 255;

      if (f.id === "reservoir") {
        let fr = 60,
          fg = 140,
          fb = 255,
          fa = 90;
        if (d < RESERVOIR.goc) {
          fr = 255;
          fg = 92;
          fb = 60;
          fa = 165;
        } else if (d < RESERVOIR.owc) {
          fr = 40;
          fg = 210;
          fb = 95;
          fa = 165;
        }
        const nearContact = Math.abs(d - RESERVOIR.owc) < 14 || Math.abs(d - RESERVOIR.goc) < 14;
        if (nearContact) fa = 255;
        fimg.data[i] = fr;
        fimg.data[i + 1] = fg;
        fimg.data[i + 2] = fb;
        fimg.data[i + 3] = fa;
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
  t.anisotropy = 4;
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

const SAVANNA = [new THREE.Color("#a58f5a"), new THREE.Color("#8e8049"), new THREE.Color("#b49a63"), new THREE.Color("#6f6f3c")];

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
      (x, z, h) => {
        const n = fbm(x * 0.004, z * 0.004);
        const i = Math.min(3, Math.floor(n * 4.2));
        const c = SAVANNA[Math.max(0, i)].clone();
        c.offsetHSL(0, 0, (hash(x, z) - 0.5) * 0.04 + h * 0.0004);
        return c;
      },
    );
    ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    road = new THREE.Mesh(new THREE.PlaneGeometry(2400, 9), new THREE.MeshStandardMaterial({ color: "#6d6256", roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(-1260, 0.06, -70);
    road.receiveShadow = true;
    group.add(road);
    trees = buildTrees();
    group.add(trees);
  } else {
    const geo = holedGrid(
      7200,
      180,
      CUT,
      (x, z) => (fbm(x * 0.01, z * 0.01) - 0.5) * 2.4,
      (x, z) => new THREE.Color(env === "deep" ? "#4f5248" : "#9c916f").offsetHSL(0, 0, (fbm(x * 0.02, z * 0.02) - 0.5) * 0.08),
    );
    seabed = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = top;
    seabed.receiveShadow = true;
    group.add(seabed);
  }

  // Patch over the cutaway: opaque normally, ghosted in x-ray mode.
  const patchMat =
    env === "onshore"
      ? new THREE.MeshStandardMaterial({ color: "#9e8a58", roughness: 0.97, metalness: 0, transparent: true, opacity: 1 })
      : new THREE.MeshStandardMaterial({ color: env === "deep" ? "#4f5248" : "#9c916f", roughness: 1, transparent: true, opacity: 1 });
  const patch = new THREE.Mesh(patchGeometry(), patchMat);
  patch.position.y = top + 0.02;
  patch.receiveShadow = true;
  group.add(patch);

  // Cross-section walls.
  const face = paintSection(1024, 544, (col) => Math.abs((col / 1023) * 2 * HALF - HALF));
  const side = paintSection(512, 544, (col) => Math.hypot(HALF, (col / 511) * PIT));
  const front = paintSection(1024, 544, (col) => Math.hypot((col / 1023) * 2 * HALF - HALF, PIT));

  const faceTex = texture(face.rock);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.92, metalness: 0 });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, H), faceMat);
  faceMesh.position.set(0, top - H / 2, 0);
  faceMesh.receiveShadow = true;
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

/* ------------------------------------------------------------------ */
/* Wellbore on the cross-section                                       */
/* ------------------------------------------------------------------ */

export type WellView = {
  env: Env;
  t: number;
  dt: number;
  /** Drill floor height (world y) and whether a string is in the hole. */
  floorY: number;
  stringIn: boolean;
  depth: number;
  /** Bit depth (differs from hole depth while tripping). */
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
  stuck: boolean;
  shutIn: boolean;
  mw: number;
  tool: number | null;
  tubing: number;
  perforate: number;
  perforated: boolean;
  production: { oil: number; wc: number } | null;
  plannedPath: number;
};

const HOLE_R = [3.4, 2.5, 1.7];

/** A unit-height box spanning y 0..-1, so scale.y = length and position.y = top. */
function strip(w: number, d: number, m: THREE.Material) {
  const g = new THREE.BoxGeometry(w, 1, d);
  g.translate(0, -0.5, 0);
  return new THREE.Mesh(g, m);
}

function stripeTexture() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#9aa3ad";
  ctx.fillRect(0, 0, 8, 64);
  ctx.fillStyle = "#5c646d";
  for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 8, 6);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WellVisual {
  readonly group = new THREE.Group();
  private env: Env;
  private holes: THREE.Mesh[] = [];
  private casings: THREE.Mesh[][] = [];
  private cements: THREE.Mesh[][] = [];
  private conductor: THREE.Mesh[] = [];
  private stringFace: THREE.Mesh;
  private stringTex: THREE.Texture;
  private stringAir: THREE.Mesh;
  private bit: THREE.Mesh;
  private bitMat: THREE.MeshStandardMaterial;
  private bitHalo: THREE.Sprite;
  private tool: THREE.Mesh;
  private cable: THREE.Mesh;
  private tubing: THREE.Mesh[] = [];
  private packer: THREE.Mesh;
  private perfs: THREE.Mesh[] = [];
  private perfMat: THREE.MeshBasicMaterial;
  private flash: THREE.PointLight;
  private mudDown: Stream;
  private mudUp: Stream;
  private gas: Stream;
  private loss: Stream;
  private oil: Stream;
  private planned: THREE.Line;
  private target: THREE.Mesh;
  private view: WellView | null = null;

  constructor(env: Env) {
    this.env = env;
    const top = seabedY(env);
    const holeMat = new THREE.MeshStandardMaterial({ color: "#16130f", roughness: 1 });
    const casingMat = mat(C.steel, { metal: 0.85, rough: 0.35 });
    const cementMat = new THREE.MeshStandardMaterial({ color: "#c9c6bd", roughness: 0.95 });

    for (let i = 0; i < SECTIONS.length; i++) {
      const r = HOLE_R[i];
      const h = strip(r * 2, 0.7, holeMat);
      h.position.set(0, yAt(env, i === 0 ? 0 : SECTIONS[i - 1].to), 0.35);
      h.visible = false;
      this.holes.push(h);
      this.group.add(h);
      const cs: THREE.Mesh[] = [];
      const ce: THREE.Mesh[] = [];
      for (const sx of [-1, 1]) {
        const c = strip(0.42, 0.9, casingMat);
        c.position.set(sx * r * 0.8, top, 0.45);
        c.visible = false;
        cs.push(c);
        const cm = strip(r * 0.2, 0.8, cementMat);
        cm.position.set(sx * r * 0.9, top, 0.4);
        cm.visible = false;
        ce.push(cm);
        this.group.add(c, cm);
      }
      this.casings.push(cs);
      this.cements.push(ce);
    }
    for (const sx of [-1, 1]) {
      const c = strip(0.6, 1, mat(C.darkSteel, { metal: 0.8, rough: 0.4 }));
      c.position.set(sx * 4.3, top, 0.5);
      c.visible = false;
      this.conductor.push(c);
      this.group.add(c);
    }

    this.stringTex = stripeTexture();
    this.stringFace = strip(0.9, 1, new THREE.MeshStandardMaterial({ map: this.stringTex, metalness: 0.7, roughness: 0.4 }));
    this.stringFace.position.z = 0.6;
    this.group.add(this.stringFace);
    const airGeo = new THREE.CylinderGeometry(0.35, 0.35, 1, 10);
    airGeo.translate(0, -0.5, 0);
    this.stringAir = new THREE.Mesh(airGeo, new THREE.MeshStandardMaterial({ map: this.stringTex, metalness: 0.7, roughness: 0.4 }));
    this.group.add(this.stringAir);

    this.bitMat = new THREE.MeshStandardMaterial({ color: "#ffb36b", emissive: new THREE.Color("#ff6a1a"), emissiveIntensity: 0, metalness: 0.6, roughness: 0.4 });
    const bitGeo = new THREE.ConeGeometry(1, 1.6, 4);
    bitGeo.rotateX(Math.PI);
    bitGeo.translate(0, -0.8, 0);
    this.bit = new THREE.Mesh(bitGeo, this.bitMat);
    this.bit.position.z = 0.7;
    this.group.add(this.bit);
    this.bitHalo = halo("#ff7a2a", 12);
    this.bitHalo.position.z = 2;
    this.group.add(this.bitHalo);

    this.tool = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4, 0.8), new THREE.MeshStandardMaterial({ color: C.yellow, emissive: new THREE.Color("#ffcc33"), emissiveIntensity: 0.6 }));
    this.tool.position.z = 0.8;
    this.cable = strip(0.12, 0.2, new THREE.MeshBasicMaterial({ color: "#ffe08a" }));
    this.cable.position.z = 0.8;
    this.group.add(this.tool, this.cable);

    const tubingMat = mat("#8fa99a", { metal: 0.7, rough: 0.35 });
    for (const sx of [-1, 1]) {
      const t = strip(0.22, 0.8, tubingMat);
      t.position.set(sx * 0.55, top, 0.75);
      t.visible = false;
      this.tubing.push(t);
      this.group.add(t);
    }
    this.packer = B(HOLE_R[2] * 1.6, 1.4, 0.9, mat("#c0503a", { metal: 0.4 }), 0, yAt(env, RESERVOIR.packer), 0.6);
    this.packer.visible = false;
    this.group.add(this.packer);

    this.perfMat = new THREE.MeshBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0 });
    for (let d = RESERVOIR.perfTop; d <= RESERVOIR.perfBase; d += 22) {
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 0.3), this.perfMat);
        p.position.set(sx * (HOLE_R[2] + 2.3), yAt(env, d), 0.6);
        this.perfs.push(p);
        this.group.add(p);
      }
    }
    this.flash = new THREE.PointLight("#ffcf7a", 0, 80, 1.5);
    this.flash.position.set(0, yAt(env, (RESERVOIR.perfTop + RESERVOIR.perfBase) / 2), 6);
    this.group.add(this.flash);

    this.mudDown = new Stream(140, 1.2);
    this.mudUp = new Stream(220, 1.3);
    this.gas = new Stream(90, 2.2);
    this.loss = new Stream(120, 1.6);
    this.oil = new Stream(160, 1.4);
    this.mudDown.color.set("#58b6ff");
    this.mudUp.color.set("#c98a4a");
    this.gas.color.set("#ff4d4d");
    this.loss.color.set("#ff9a3d");
    this.oil.color.set("#39e07d");
    this.oil.color2 = new THREE.Color("#4aa3ff");
    for (const s of [this.mudDown, this.mudUp, this.gas, this.loss, this.oil]) this.group.add(s.points);

    // Planned path and target ring.
    const pathGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, top, 1.2), new THREE.Vector3(0, yAt(env, 9450), 1.2)]);
    this.planned = new THREE.Line(pathGeo, new THREE.LineDashedMaterial({ color: "#7cf4ff", dashSize: 4, gapSize: 3, transparent: true, opacity: 0 }));
    this.planned.computeLineDistances();
    this.group.add(this.planned);
    this.target = new THREE.Mesh(new THREE.TorusGeometry(9, 0.6, 8, 48), new THREE.MeshBasicMaterial({ color: "#7cf4ff", transparent: true, opacity: 0 }));
    this.target.position.set(0, yAt(env, RESERVOIR.goc + 120), 1);
    this.group.add(this.target);

    this.mudDown.setPath((u, i, out) => {
      const v = this.view;
      const bitY = v ? yAt(this.env, v.bitDepth) : top;
      out.set((i % 2 ? 0.15 : -0.15), top + (bitY - top) * u, 1.1);
    });
    this.mudUp.setPath((u, i, out) => {
      const v = this.view;
      const bitY = v ? yAt(this.env, v.bitDepth) : top;
      const y = bitY + (top - bitY) * u;
      const d = (top - y) / DS;
      const s = d < SECTIONS[0].to ? 0 : d < SECTIONS[1].to ? 1 : 2;
      const r = HOLE_R[Math.min(s, v?.section ?? 0)] * (v && s < v.casingSet ? 0.6 : 0.62);
      out.set((i % 2 ? 1 : -1) * (r - 0.15 + (i % 3) * 0.12), y, 1.1);
    });
    this.gas.setPath((u, i, out) => {
      const v = this.view;
      const bitY = v ? yAt(this.env, v.bitDepth) : top;
      const span = v?.shutIn ? 0.25 : 1;
      const y = bitY + (top - bitY) * u * span;
      out.set((i % 2 ? 1 : -1) * (0.9 + Math.sin(i * 7.3 + u * 20) * 0.4), y, 1.3);
    });
    this.loss.setPath((u, i, out) => {
      const v = this.view;
      const d = v ? Math.max(v.casingSet > 0 ? SECTIONS[v.casingSet - 1].to : 200, v.depth - 600) : 0;
      const y0 = yAt(this.env, d);
      const a = (i / 120) * Math.PI * 2;
      const rr = 2 + u * 22;
      out.set(Math.cos(a) * rr * (i % 2 ? 1 : -1), y0 - Math.sin(a) * rr * 0.35, 1.2);
    });
    this.oil.setPath((u, i, out) => {
      const yb = yAt(this.env, RESERVOIR.perfBase);
      out.set((i % 2 ? 0.2 : -0.2), yb + (top - yb) * u, 1.2);
    });
  }

  update(v: WellView) {
    this.view = v;
    const env = this.env;
    const top = seabedY(env);
    const bitY = yAt(env, v.bitDepth);

    // Open hole per section.
    for (let i = 0; i < SECTIONS.length; i++) {
      const from = i === 0 ? 0 : SECTIONS[i - 1].to;
      const to = Math.min(SECTIONS[i].to, v.depth);
      const h = this.holes[i];
      h.visible = to > from + 1;
      if (h.visible) h.scale.y = (to - from) * DS;
    }
    // Conductor.
    for (const c of this.conductor) {
      c.visible = v.conductor > 0;
      c.scale.y = Math.max(0.01, v.conductor * 250 * DS);
    }
    // Casing and cement.
    for (let i = 0; i < SECTIONS.length; i++) {
      const run = v.casingRun && v.casingRun.i === i ? v.casingRun.p : i < v.casingSet ? 1 : 0;
      const len = SECTIONS[i].to * DS;
      const pipe = Math.min(1, run / 0.6);
      const cement = Math.max(0, (run - 0.6) / 0.4);
      const tocFt = i === 0 ? 0 : SECTIONS[i].to * 0.55;
      for (const c of this.casings[i]) {
        c.visible = pipe > 0;
        c.scale.y = Math.max(0.01, len * pipe);
      }
      for (const c of this.cements[i]) {
        c.visible = cement > 0;
        const cLen = (SECTIONS[i].to - tocFt) * DS * cement;
        c.scale.y = Math.max(0.01, cLen);
        c.position.y = yAt(env, SECTIONS[i].to) + cLen;
      }
    }

    // Drill string, bit and mud.
    const stringIn = v.stringIn;
    this.stringFace.visible = stringIn && v.bitDepth > 1;
    this.stringAir.visible = stringIn;
    this.bit.visible = stringIn && v.bitDepth > 1;
    if (stringIn) {
      this.stringFace.position.y = top;
      this.stringFace.scale.y = Math.max(0.01, top - bitY);
      this.stringAir.position.y = v.floorY;
      this.stringAir.scale.y = Math.max(0.01, v.floorY - top);
      this.stringTex.offset.y -= (v.rpm / 60) * v.dt * (v.stuck ? 0 : 1);
      const r = HOLE_R[Math.min(v.section, 2)] * 0.92;
      this.bit.scale.set(r, 1, r);
      this.bit.position.y = bitY + 1.6;
      this.bit.rotation.y += (v.rpm / 60) * v.dt * Math.PI * 2 * (v.stuck ? 0 : 1);
      this.bitMat.emissiveIntensity = v.stuck ? 2.4 : v.drilling ? 1.6 + Math.sin(v.t * 18) * 0.4 : 0.3;
      this.bitMat.emissive.set(v.stuck ? "#ff2020" : "#ff6a1a");
    }
    this.bitHalo.visible = this.bit.visible;
    this.bitHalo.position.y = bitY + 0.6;
    this.bitHalo.material.color.set(v.stuck ? "#ff2a2a" : "#ff7a2a");
    this.bitHalo.material.opacity = v.stuck ? 0.9 : v.drilling ? 0.75 + Math.sin(v.t * 18) * 0.15 : 0.25;
    const pumping = stringIn && v.flow > 50 && !v.shutIn;
    this.mudDown.active = this.mudUp.active = pumping && v.bitDepth > 1;
    this.mudDown.speed = this.mudUp.speed = 0.05 + v.flow / 6000;
    const heavy = THREE.MathUtils.clamp((v.mw - 8.6) / 4, 0, 1);
    this.mudDown.color.setHSL(0.58 - heavy * 0.2, 0.85, 0.62);
    this.gas.active = v.kick && stringIn;
    this.gas.speed = v.shutIn ? 0.05 : 0.22;
    this.loss.active = v.losing;
    this.loss.speed = 0.25;
    for (const s of [this.mudDown, this.mudUp, this.gas, this.loss]) s.update(v.dt);

    // Wireline.
    this.tool.visible = this.cable.visible = v.tool !== null;
    if (v.tool !== null) {
      const ty = yAt(env, v.tool);
      this.tool.position.y = ty - 2;
      this.cable.position.y = v.floorY;
      this.cable.scale.y = Math.max(0.01, v.floorY - ty);
    }

    // Completion.
    const tubeLen = (top - yAt(env, RESERVOIR.packer)) * v.tubing;
    for (const t of this.tubing) {
      t.visible = v.tubing > 0;
      t.scale.y = Math.max(0.01, tubeLen);
    }
    this.packer.visible = v.tubing >= 1;
    const flashOn = v.perforate > 0 && v.perforate < 1;
    const shotsFired = v.perforate;
    this.perfMat.opacity = v.perforated ? 0.85 : flashOn ? Math.min(1, shotsFired * 3) : 0;
    this.perfMat.color.set(flashOn ? "#fff1b0" : "#ffb347");
    for (let i = 0; i < this.perfs.length; i++) {
      const p = this.perfs[i];
      const reach = v.perforated ? 1 : THREE.MathUtils.clamp(shotsFired * this.perfs.length - i, 0, 1);
      p.scale.x = Math.max(0.01, reach);
      p.visible = reach > 0;
    }
    this.flash.intensity = flashOn ? (Math.sin(v.t * 40) > 0.2 ? 6000 : 400) : 0;

    // Production up the tubing.
    this.oil.active = v.production !== null && v.production.oil > 1;
    if (v.production) {
      this.oil.speed = 0.06 + Math.min(0.35, v.production.oil / 60000);
      this.oil.mix = v.production.wc;
    }
    this.oil.update(v.dt);

    // Plan overlay.
    const pm = this.planned.material as THREE.LineDashedMaterial;
    pm.opacity = v.plannedPath;
    const tm = this.target.material as THREE.MeshBasicMaterial;
    tm.opacity = v.plannedPath * (0.6 + Math.sin(v.t * 3) * 0.3);
    this.target.rotation.z = v.t * 0.4;
  }
}

export function setLabelsVisible(objs: THREE.Object3D[], on: boolean) {
  for (const o of objs) o.visible = on;
}

export { fresh };
