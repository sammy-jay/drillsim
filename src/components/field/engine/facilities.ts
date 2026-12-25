import * as THREE from "three";
import type { Env } from "@/lib/field/model";
import { SLOTS } from "@/lib/field/wells";
import { C, Flame, MID, NEAR, Stream, easeOutBack, fresh, halo, hullGeo, label, mat, seg, smooth, tag } from "./kit";
import { chemSkid, firewater, lact, testSeparator } from "./plant";
import { BLUE, Build, CHROME, DARK, GRATE, ORANGE, RED, RUBBER, STEEL, WHITE, YELLOW, crane, genset, helideck, lifeboat, windowWall } from "./parts";
import { makeTruck } from "./rigs";

export type FacilityInput = {
  t: number;
  dt: number;
  night: number;
  seabedY: number;
  /** Trees on the slots, with 0..1 install progress. */
  trees: { x: number; k: number; injector: boolean }[];
  /** 0..1 progress of commissioning. */
  commission: number;
  online: boolean;
  oil: number;
  gas: number;
  wc: number;
  tankFrac: number;
  /** Offload progress 0..1 (0 = none running). */
  offload: number;
  esp: boolean;
  ended: boolean;
  /** The rig is over the location (the subsea template is in place). */
  rigged: boolean;
};

export type Facility = {
  group: THREE.Group;
  labels: THREE.Object3D[];
  focus: THREE.Vector3;
  subseaFocus: THREE.Vector3 | null;
  update(a: FacilityInput): void;
};

/** Path function along a polyline, parameterised by length. */
function polyline(points: THREE.Vector3[]) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) lens.push(lens[i - 1] + points[i].distanceTo(points[i - 1]));
  const total = lens[lens.length - 1];
  return (u: number, i: number, out: THREE.Vector3) => {
    const d = u * total;
    let k = 1;
    while (k < lens.length - 1 && lens[k] < d) k++;
    const a = points[k - 1];
    const b = points[k];
    const f = (d - lens[k - 1]) / Math.max(0.0001, lens[k] - lens[k - 1]);
    out.lerpVectors(a, b, f);
    out.y += (i % 3) * 0.12;
    out.x += ((i % 2) - 0.5) * 0.2;
  };
}

function pipeAlong(points: THREE.Vector3[], r: number, m: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.05);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, points.length * 12), r, 8), m);
  mesh.castShadow = true;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Christmas trees                                                     */
/* ------------------------------------------------------------------ */

/** Surface Christmas tree: master valves, flow cross with two wings, swab valve and gauge. */
function surfaceTree(paint: THREE.Material) {
  const b = new Build();
  const flange = (y: number, r = 0.52) => {
    b.cyl(STEEL(), r, 0.2, 0, y, 0, r, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.cyl(DARK(), 0.04, 0.3, Math.cos(a) * r * 0.82, y - 0.05, Math.sin(a) * r * 0.82, 0.04, 6);
    }
  };
  const gate = (y: number) => {
    b.box(paint, 0.72, 0.72, 0.6, 0, y, 0);
    b.hcyl(paint, 0.27, 0.5, 0, y + 0.36, 0.5, "z", 16);
    b.hcyl(STEEL(), 0.08, 0.5, 0, y + 0.36, 0.95, "z", 8);
    b.torus(YELLOW(), 0.34, 0.035, 0, y + 0.36, 1.15, "z", 20);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      b.rod(YELLOW(), [Math.cos(a) * 0.34, y + 0.36 + Math.sin(a) * 0.34, 1.15], [-Math.cos(a) * 0.34, y + 0.36 - Math.sin(a) * 0.34, 1.15], 0.022, 5);
    }
  };
  // Casing head, tubing head and casing valves.
  b.cyl(STEEL(), 0.62, 0.8, 0, 0, 0, 0.58, 24);
  flange(0.8, 0.66);
  b.cyl(STEEL(), 0.52, 0.6, 0, 1, 0, 0.5, 24);
  for (const s of [-1, 1]) {
    b.valve(s * 0.95, 0.4, 0, 0.1, "x", STEEL(), "front");
    b.valve(s * 0.9, 1.3, 0, 0.09, "x", STEEL(), "front");
  }
  flange(1.6);
  gate(1.82);
  flange(2.55, 0.46);
  gate(2.78);
  // Hydraulic actuator on the upper master valve.
  b.hcyl(BLUE(), 0.24, 0.7, 0, 3.14, -0.65, "z", 16);
  flange(3.5, 0.46);
  b.box(paint, 0.66, 0.62, 0.62, 0, 3.7, 0);
  for (const s of [-1, 1]) {
    b.hcyl(STEEL(), 0.34, 0.14, s * 0.42, 4.01, 0, "x", 18);
    b.box(paint, 0.55, 0.52, 0.46, s * 0.8, 3.75, 0);
    b.hcyl(STEEL(), 0.06, 0.6, s * 0.8, 4.01, 0.5, "z", 8);
    b.torus(YELLOW(), 0.25, 0.03, s * 0.8, 4.01, 0.8, "z", 16);
    b.hcyl(STEEL(), 0.3, 0.12, s * 1.15, 4.01, 0, "x", 18);
  }
  // Choke body on the production wing.
  b.ball(paint, 0.3, 1.5, 4.01, 0, 1, 14);
  b.cyl(CHROME(), 0.1, 0.5, 1.5, 4.2, 0, 0.1, 10);
  b.torus(RED(), 0.22, 0.03, 1.5, 4.7, 0, "y", 16);
  flange(4.36, 0.42);
  gate(4.56);
  b.cyl(STEEL(), 0.28, 0.45, 0, 5.28, 0, 0.18, 18);
  b.cyl(STEEL(), 0.03, 0.4, 0, 5.7, 0, 0.03, 6);
  b.hcyl(CHROME(), 0.17, 0.07, 0, 6.2, 0.02, "z", 20);
  b.hcyl(WHITE(), 0.145, 0.02, 0, 6.2, 0.07, "z", 20);
  return b.done();
}

/** Subsea tree on its guide base, with ROV panel and a flowline jumper. */
function subseaTree(paint: THREE.Material) {
  const b = new Build();
  const frame = YELLOW();
  b.box(mat("#50565c", { metal: 0.5 }), 6.4, 0.5, 6.4, 0, 0, 0);
  b.cyl(STEEL(), 1, 1.2, 0, 0.5, 0, 0.9, 26);
  const w = 2.7;
  for (const [x, z] of [[-w, -w], [w, -w], [w, w], [-w, w]] as [number, number][]) {
    b.rod(frame, [x, 0.4, z], [x, 5.6, z], 0.14, 8);
    b.rod(frame, [x, 5.6, z], [x * 0.5, 6.8, z * 0.5], 0.11, 8);
  }
  for (const y of [2, 5.6]) {
    b.rod(frame, [-w, y, -w], [w, y, -w], 0.11, 8);
    b.rod(frame, [-w, y, w], [w, y, w], 0.11, 8);
    b.rod(frame, [-w, y, -w], [-w, y, w], 0.11, 8);
    b.rod(frame, [w, y, -w], [w, y, w], 0.11, 8);
  }
  b.box(paint, 1.7, 2.6, 1.6, 0, 1.6, 0);
  b.cyl(STEEL(), 0.55, 1.6, 0, 4.2, 0, 0.45, 22);
  for (const s of [-1, 1]) {
    b.box(paint, 1, 0.8, 0.9, s * 1.35, 2.5, 0);
    b.hcyl(BLUE(), 0.34, 0.9, s * 1.35, 2.9, 0.85, "z", 16);
  }
  // ROV panel with torque buckets.
  b.box(mat("#e8e0c0", { metal: 0.1 }), 3, 2, 0.15, 0, 2.6, w);
  for (let i = 0; i < 6; i++) b.hcyl(DARK(), 0.2, 0.2, -1 + (i % 3), 3 + Math.floor(i / 3), w + 0.12, "z", 14);
  b.box(mat("#d7a51e"), 1.2, 1.6, 1, -1.5, 1, -1.9);
  b.pipe(mat("#d9822b", { metal: 0.3 }), [[2, 2.9, 0], [4, 2.9, 0], [4.8, 4.4, -0.4], [6, 4.4, -0.8], [6.8, 1.2, -1.2]], 0.2, 12);
  return b.done();
}

function makeROV() {
  const g = new THREE.Group();
  const b = new Build();
  b.box(YELLOW(), 3.2, 1.1, 4.6, 0, 0.5, 0);
  b.box(mat("#d8541a"), 3.22, 0.25, 4.62, 0, 0.9, 0);
  for (const sx of [-1.45, 1.45]) {
    b.box(DARK(), 0.12, 0.12, 4.6, sx, -1.2, 0);
    for (const z of [-2, 0, 2]) b.box(DARK(), 0.12, 1.7, 0.12, sx, -1.15, z);
    b.hcyl(DARK(), 0.42, 0.35, sx * 0.7, -0.2, -2.2, "z", 16);
    b.torus(YELLOW(), 0.46, 0.06, sx * 0.7, -0.2, -2.4, "z", 18);
    // Manipulator arms.
    b.rod(STEEL(), [sx * 0.75, -0.5, 2.2], [sx * 0.85, -0.2, 3.4], 0.1, 8);
    b.rod(STEEL(), [sx * 0.85, -0.2, 3.4], [sx * 0.5, -0.5, 4.3], 0.08, 8);
    b.box(CHROME(), 0.25, 0.1, 0.35, sx * 0.5, -0.55, 4.4);
  }
  b.box(mat("#3c4248"), 2.2, 0.9, 2.6, 0, -0.5, -0.2);
  b.box(RUBBER(), 0.7, 0.4, 0.5, 0, 0, 2.35);
  g.add(b.done());
  const lamp = fresh("#ffffff", { emissive: "#fff3c8", ei: 6 });
  for (const x of [-1.1, 1.1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lamp);
    m.position.set(x, 0.3, 2.45);
    g.add(m);
  }
  const l = new THREE.PointLight("#fff3d6", 420, 60, 1.4);
  l.position.set(0, -0.6, 6);
  g.add(l);
  return g;
}

/** Trees on every slot, created once and shown as the wells are completed. */
function treeRow(make: (paint: THREE.Material) => THREE.Group, baseY: number, drop: number, id = "tree") {
  const group = new THREE.Group();
  const oil = SLOTS.map(() => make(RED()));
  const water = SLOTS.map(() => make(BLUE()));
  for (const g of [...oil, ...water]) {
    g.visible = false;
    group.add(g);
    tag(g, id, null, 0, 2.5, 0, { r: 3.2 });
  }
  return {
    group,
    update(trees: FacilityInput["trees"]) {
      for (const list of [oil, water]) for (const g of list) g.visible = false;
      for (const t of trees) {
        const i = SLOTS.indexOf(t.x);
        const g = (t.injector ? water : oil)[i];
        if (!g || t.k <= 0) continue;
        g.visible = true;
        g.position.set(t.x, baseY + (1 - smooth(t.k)) * drop, 0);
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Onshore Early Production Facility                                   */
/* ------------------------------------------------------------------ */

export function makeEPF(): Facility {
  const group = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const O = new THREE.Vector3(175, 0, -70);
  const site = new THREE.Group();
  site.position.copy(O);
  group.add(site);

  const row = treeRow(surfaceTree, 0.1, 12);
  group.add(row.group);
  const lTree = label("Christmas trees", "default", "tree");
  lTree.position.set(2.5, 7.6, 0);
  group.add(lTree);
  labels.push(lTree);

  const parts: { obj: THREE.Object3D; at: number }[] = [];
  const add = (obj: THREE.Object3D, at: number) => {
    site.add(obj);
    parts.push({ obj, at });
    return obj;
  };

  const make = (fn: (b: Build) => void) => {
    const b = new Build();
    fn(b);
    return b.done();
  };
  const put = (fn: (b: Build) => void, x: number, y: number, z: number, at: number) => {
    const g = make(fn);
    g.position.set(x, y, z);
    return add(g, at);
  };
  put((b) => {
    b.box(mat(C.gravel, { metal: 0, rough: 1 }), 130, 0.5, 90, 0, 0, 0);
    for (const [x, z, w, d] of [[-32, 14, 26, 14], [-10, 14, 22, 12], [16, 10, 40, 34], [-30, -20, 46, 12]] as [number, number, number, number][]) b.box(mat(C.concrete, { metal: 0, rough: 0.95 }), w, 0.12, d, x - 10, 0.48, z);
  }, 20, -0.2, 0, 0);
  // Inlet manifold: one branch per slot.
  put((b) => {
    b.box(DARK(), 9, 0.3, 6, 0, 0, 0);
    b.hcyl(STEEL(), 0.3, 8, 0, 1.5, -2, "x", 16);
    b.hcyl(STEEL(), 0.22, 8, 0, 2.5, -2, "x", 16);
    for (let i = 0; i < 4; i++) {
      const x = -3 + i * 2;
      b.pipe(STEEL(), [[x, 0.4, 3], [x, 1.5, 3], [x, 1.5, -2]], 0.13);
      b.valve(x, 1.5, 1.2, 0.17, "z", RED());
      b.valve(x, 1.5, -0.6, 0.17, "z", RED());
    }
  }, -32, 0.3, 14, 0.06);
  // Three-phase separator on its skid, with nozzles, platform and relief valve.
  put((b) => {
    b.box(DARK(), 17, 0.4, 5, 0, 0, 0);
    b.vessel(WHITE(), 1.8, 12.5, 0, 3.4, 0, "x");
    b.hcyl(STEEL(), 0.55, 0.5, -6, 4.6, 1.2, "z", 16);
    for (const x of [-4.5, 0, 4.5]) {
      b.cyl(STEEL(), 0.22, 1, x, 5, 0, 0.22, 12);
      b.cyl(STEEL(), 0.38, 0.14, x, 5.9, 0, 0.38, 16);
    }
    b.pipe(STEEL(), [[4.5, 6, 0], [4.5, 7, 0], [7.8, 7, 0], [7.8, 0.6, 0]], 0.18);
    b.pipe(STEEL(), [[0, 1.7, 0], [0, 0.8, 0], [0, 0.8, 2.2], [8, 0.8, 2.2]], 0.15);
    b.valve(3, 0.8, 2.2, 0.2, "x", RED());
    b.pipe(STEEL(), [[-3.4, 1.7, 0], [-3.4, 0.8, 0], [-3.4, 0.8, -2.2], [8, 0.8, -2.2]], 0.13);
    b.box(GRATE(), 9, 0.1, 1.1, 0, 4.6, -2.2);
    b.rail([[-4.5, 4.7, -2.7], [4.5, 4.7, -2.7]]);
    b.ladder(5, 0.4, -2.4, 4.2, -1);
    for (const x of [-2.2, 2.2]) b.box(CHROME(), 0.14, 1.6, 0.14, x, 2.7, 1.86);
  }, -12, 0.3, 14, 0.12);
  // Vertical heater treater with stack.
  put((b) => {
    b.cyl(mat("#d8d2c4", { metal: 0.4 }), 2.1, 8.6, 0, 0.9, 0, 2.1, 30);
    b.ball(mat("#d8d2c4", { metal: 0.4 }), 2.1, 0, 9.5, 0, 0.4, 28);
    b.cyl(DARK(), 2.2, 0.9, 0, 0, 0, 2.2, 28);
    b.cyl(DARK(), 0.4, 5.4, 1.3, 9.6, 0, 0.4, 16);
    b.hcyl(DARK(), 0.75, 1.3, 0, 2.4, 2.4, "z", 20);
    b.ladder(0, 0.3, -2.4, 9, -1);
    b.cyl(GRATE(), 3, 0.1, 0, 7.4, 0, 3, 24);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const a2 = ((k + 1) / 10) * Math.PI * 2;
      b.rail([[Math.cos(a) * 2.95, 7.5, Math.sin(a) * 2.95], [Math.cos(a2) * 2.95, 7.5, Math.sin(a2) * 2.95]], 1);
    }
    b.pipe(STEEL(), [[2.1, 3.4, 0], [3.4, 3.4, 0], [3.4, 0.5, 0], [9, 0.5, 0]], 0.17);
  }, 6, 0.3, 14, 0.18);
  put((b) => {
    b.cyl(WHITE(), 1, 5.6, 0, 1.2, 0, 1, 24);
    b.ball(WHITE(), 1, 0, 6.8, 0, 0.5, 20);
    b.cyl(DARK(), 1.05, 1.2, 0, 0, 0, 1.05, 20);
    b.pipe(STEEL(), [[0, 7.2, 0], [0, 8.2, 0], [2.6, 8.2, 0], [2.6, 0.5, 0]], 0.14);
  }, 6, 0.3, 4, 0.22);
  put((b) => {
    b.cyl(mat("#4f7d95", { metal: 0.35 }), 3.2, 5, 0, 0, 0, 3.2, 36);
    for (const y of [1.6, 3.3]) b.torus(mat("#4f7d95"), 3.22, 0.06, 0, y, 0, "y", 36);
    b.cyl(mat("#3d6377", { metal: 0.35 }), 3.3, 0.35, 0, 5, 0, 2.9, 36);
    b.ladder(0, 0, 3.4, 5, 1);
  }, -14, 0.3, -4, 0.26);
  // Storage tanks inside a bund, with spiral stairs and level gauges.
  const levels: THREE.Mesh[] = [];
  put((b) => {
    const wall = mat(C.concrete, { metal: 0, rough: 0.95 });
    for (const z of [-17, 17]) b.box(wall, 34, 1.1, 0.4, 0, 0, z);
    for (const x of [-17, 17]) b.box(wall, 0.4, 1.1, 34, x, 0, 0);
  }, 36, 0.3, 10, 0.3);
  [
    [28, 18],
    [44, 18],
    [28, 2],
    [44, 2],
  ].forEach(([x, z], i) => {
    const t = make((b) => {
      const paint = mat("#dedcd3", { metal: 0.3, rough: 0.5 });
      b.cyl(paint, 6, 10, 0, 0, 0, 6, 48);
      for (const y of [2, 4, 6, 8]) b.torus(paint, 6.01, 0.04, 0, y, 0, "y", 48);
      b.cyl(mat("#b9b6ac", { metal: 0.35 }), 6.1, 0.7, 0, 10, 0, 0.6, 48);
      const n = 34;
      for (let k = 0; k <= n; k++) {
        const a = -0.6 - (k / n) * 2.6;
        const y = (k / n) * 10;
        b.box(GRATE(), 0.8, 0.05, 0.3, Math.cos(a) * 6.45, y, Math.sin(a) * 6.45, -a);
        if (k % 3 === 0) b.rod(YELLOW(), [Math.cos(a) * 6.85, y, Math.sin(a) * 6.85], [Math.cos(a) * 6.85, y + 1.05, Math.sin(a) * 6.85], 0.03, 5);
        if (k < n) {
          const c = -0.6 - ((k + 1) / n) * 2.6;
          b.rod(YELLOW(), [Math.cos(a) * 6.85, y + 1.05, Math.sin(a) * 6.85], [Math.cos(c) * 6.85, y + 1.05 + 10 / n, Math.sin(c) * 6.85], 0.03, 5);
        }
      }
      b.pipe(STEEL(), [[0, 0.8, 6], [0, 0.8, 7.2], [-6, 0.8, 7.2]], 0.18);
      b.valve(-2.5, 0.8, 7.2, 0.2, "x", RED());
    });
    const lv = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.2), fresh("#39e07d", { emissive: "#39e07d", ei: 1.4 }));
    lv.geometry.translate(0, 0.5, 0);
    lv.position.set(1.4, 0.1, 5.92);
    t.add(lv);
    levels.push(lv);
    t.position.set(x, 0.3, z);
    add(t, 0.32 + i * 0.05);
  });
  // Pipe rack.
  put((b) => {
    for (let x = -18; x <= 34; x += 6.5) {
      for (const z of [-1.1, 1.1]) b.box(DARK(), 0.35, 6.4, 0.35, x, 0, z);
      for (const y of [4.6, 6]) b.box(DARK(), 0.3, 0.3, 2.6, x, y, 0);
    }
    const cols = [STEEL(), mat("#b8b04a", { metal: 0.4 }), mat("#3f7a46", { metal: 0.4 }), RED()];
    for (let k = 0; k < 4; k++) {
      b.hcyl(cols[k], 0.13 + (k % 2) * 0.05, 54, 8, 5.1, -0.8 + k * 0.52, "x", 12);
      b.hcyl(cols[(k + 1) % 4], 0.12, 54, 8, 6.45, -0.75 + k * 0.5, "x", 12);
    }
  }, 0, 0.3, 26, 0.5);
  // Control room, gas engines, injection pumps.
  const win = fresh("#31424d", { emissive: "#ffd48a", ei: 0, metal: 0.5, rough: 0.12 });
  put((b) => {
    b.cabin(WHITE(), 12, 3.6, 6, 0, 0, 0, { windows: win, ac: true });
    b.cyl(WHITE(), 0.06, 9, 5, 3.6, -2, 0.04, 8);
    b.person(-3, 0, 4.4, 0.6, ORANGE(), WHITE());
    b.person(-1.8, 0, 4.8, -1.9, mat("#25476f", { metal: 0, rough: 0.8 }), YELLOW());
  }, -34, 0.3, -18, 0.56);
  put((b) => {
    genset(b, 0, 0, 0, mat("#2d5f86", { metal: 0.35 }));
    genset(b, 0, 0, -4.2, mat("#2d5f86", { metal: 0.35 }));
    for (let i = 0; i < 3; i++) {
      b.box(DARK(), 4.4, 0.3, 1.6, 12, 0, -i * 2.4);
      b.hcyl(BLUE(), 0.5, 1.6, 13, 0.95, -i * 2.4, "x", 18);
      b.hcyl(RED(), 0.6, 0.6, 11.3, 0.95, -i * 2.4, "x", 20);
      b.pipe(STEEL(), [[11.3, 1.5, -i * 2.4], [11.3, 2.2, -i * 2.4], [11.3, 2.2, 2]], 0.12);
    }
  }, -18, 0.3, -20, 0.6);
  // Truck loading bay with canopy and loading arms.
  put((b) => {
    b.box(mat("#3e3b36", { metal: 0, rough: 0.95 }), 16, 0.3, 14, 0, 0, 0);
    for (const x of [-6, 6]) for (const z of [-5, 5]) b.box(STEEL(), 0.4, 6.2, 0.4, x, 0.3, z);
    b.box(mat("#c9ccc9", { metal: 0.5 }), 14.5, 0.25, 12, 0, 6.5, 0);
    for (const z of [-2, 2]) b.pipe(STEEL(), [[-5.8, 0.6, z], [-5.8, 4.6, z], [-2.6, 4.6, z], [-2.6, 3.6, z]], 0.12);
  }, 68, 0.2, 10, 0.66);
  // Flare: guyed stack with knock-out drum, away from everything.
  const flareG = make((b) => {
    b.cyl(mat("#8d4a3a", { metal: 0.5 }), 0.6, 31, 0, 0, 0, 0.42, 20);
    for (let k = 0; k < 4; k++) b.cyl(WHITE(), 0.55 - k * 0.03, 2, 0, 4 + k * 8, 0, 0.54 - k * 0.03, 20);
    b.cyl(DARK(), 0.75, 1.4, 0, 31, 0, 0.85, 20);
    b.ladder(0, 0, 0.9, 30, 1);
    b.vessel(WHITE(), 1.1, 4.5, 6, 2, 0, "x");
    b.pipe(STEEL(), [[3.6, 2, 0], [0.4, 2, 0]], 0.25);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      b.rod(DARK(), [Math.cos(a) * 17, 0, Math.sin(a) * 17], [0, 29, 0], 0.035, 5);
      b.rod(DARK(), [Math.cos(a) * 17, 0, Math.sin(a) * 17], [0, 16, 0], 0.03, 5);
    }
  });
  flareG.position.set(75, 0, -32);
  const flare = new Flame(260, 1.2);
  flare.object.position.y = 32.4;
  flareG.add(flare.object);
  add(flareG, 0.72);
  put((b) => {
    const post = mat("#8c9094", { metal: 0.6 });
    for (const [ax, az, cx, cz] of [[-62, -43, 62, -43], [-62, 43, 62, 43], [62, -43, 62, 43], [-62, -43, -62, 10]] as [number, number, number, number][]) {
      const n = Math.round(Math.hypot(cx - ax, cz - az) / 4);
      for (let k = 0; k <= n; k++) b.rod(post, [ax + ((cx - ax) * k) / n, 0, az + ((cz - az) * k) / n], [ax + ((cx - ax) * k) / n, 2.1, az + ((cz - az) * k) / n], 0.05, 5);
      for (const y of [0.3, 1.2, 2.1]) b.rod(post, [ax, y, az], [cx, y, cz], 0.025, 4);
    }
  }, 20, 0.3, 0, 0.76);

  const lamps = fresh("#fff6d8", { emissive: "#fff1c2", ei: 0.3 });
  const lampLights: THREE.PointLight[] = [];
  const lampHalos: THREE.Sprite[] = [];
  for (const [x, z] of [
    [-40, 34],
    [60, 34],
    [-40, -34],
    [60, -34],
  ]) {
    const g = new THREE.Group();
    g.add(make((b) => b.cyl(DARK(), 0.14, 9, 0, 0, 0, 0.08, 10).box(DARK(), 1.4, 0.12, 0.2, 0, 9, 0)));
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), lamps);
    m.position.y = 9.4;
    g.add(m);
    const l = new THREE.PointLight("#ffe7b0", 0, 90, 1);
    l.position.y = 9.4;
    g.add(l);
    lampLights.push(l);
    const h = halo("#ffe2a8", 9);
    h.position.y = 9.4;
    g.add(h);
    lampHalos.push(h);
    g.position.set(x, 0.3, z);
    add(g, 0.78);
  }

  // Flow lines from each tree into a header, then across to the manifold.
  const header = make((b) => {
    b.hcyl(mat("#3c3f43", { metal: 0.6 }), 0.22, SLOTS[3] - SLOTS[0] + 6, (SLOTS[0] + SLOTS[3]) / 2 + 2, 0.7, -5, "x", 14);
    for (let x = SLOTS[0]; x < SLOTS[3] + 4; x += 4) b.box(DARK(), 0.5, 0.45, 0.5, x, 0.25, -5);
  });
  group.add(header);
  const jumpers = SLOTS.map((x) => {
    const g = make((b) => {
      b.pipe(mat("#3c3f43", { metal: 0.6 }), [[x + 1.75, 4.1, 0], [x + 2.6, 4.1, 0], [x + 2.6, 0.9, 0], [x + 2.6, 0.9, -5]], 0.13);
      b.valve(x + 2.6, 0.9, -2.6, 0.16, "z", RED());
    });
    group.add(g);
    return g;
  });
  const linePts = [
    new THREE.Vector3(2.6, 3.8, 0),
    new THREE.Vector3(6, 0.7, -5),
    new THREE.Vector3(22, 0.7, -5),
    new THREE.Vector3(60, 0.7, -40),
    new THREE.Vector3(O.x - 36, 0.8, O.z + 14),
    new THREE.Vector3(O.x - 32, 1.2, O.z + 14),
  ];
  const flowline = pipeAlong(linePts.slice(2), 0.24, mat("#3c3f43", { metal: 0.6 }));
  group.add(flowline);
  const crude = new Stream(160, 1.6, polyline(linePts.map((p) => p.clone().setY(p.y + 0.5))));
  crude.color.set("#39e07d");
  crude.color2 = new THREE.Color("#4aa3ff");
  group.add(crude.points);
  const process = new Stream(120, 1.4, polyline([new THREE.Vector3(-30, 2.6, 14), new THREE.Vector3(-12, 4, 14), new THREE.Vector3(6, 6, 14), new THREE.Vector3(6, 6, 26), new THREE.Vector3(28, 6, 26), new THREE.Vector3(36, 6, 10)].map((p) => p.add(O))));
  process.color.set("#39e07d");
  group.add(process.points);
  const gasLine = new Stream(80, 1.8, polyline([new THREE.Vector3(-12, 6.5, 14), new THREE.Vector3(-12, 7, 26), new THREE.Vector3(75, 7, 26), new THREE.Vector3(75, 7, -32), new THREE.Vector3(75, 32, -32)].map((p) => p.add(O))));
  gasLine.color.set("#ff6a3d");
  group.add(gasLine.points);

  const trucks = [0, 1, 2].map(() => makeTruck("tank", C.white));
  trucks.forEach((tr) => {
    tr.rotation.y = Math.PI / 2;
    group.add(tr);
  });

  // New skids: test separator, chemical injection, custody metering, firewater.
  put((b) => testSeparator(b, 0, 0, 0), -31, 0.3, 3, 0.14);
  put((b) => chemSkid(b, 0, 0, 0), -21, 0.3, 4.5, 0.2);
  put((b) => lact(b, 0, 0, 0), 55, 0.3, -6, 0.64);
  put((b) => firewater(b, 0, 0, 0), -32, 0.3, 33, 0.7);

  // Pick anchors and labels (site coordinates, parented to the part so they appear with it).
  const partAt = (x: number, z: number) => parts.find((p) => Math.abs(p.obj.position.x - x) < 0.01 && Math.abs(p.obj.position.z - z) < 0.01)?.obj ?? site;
  const T = (x: number, z: number, id: string, name: string | null, y: number, r: number, range = NEAR * 1.4, ly = 2, dx = 0, dz = 0) =>
    tag(partAt(x, z), id, name, dx, y, dz, { r, range, ly });
  T(-32, 14, "manifold", "Inlet manifold", 1.6, 4.6);
  T(-12, 14, "separator", null, 3.4, 8);
  T(6, 14, "heater", null, 4.5, 4);
  T(6, 4, "scrubber", "Gas scrubber", 3.5, 2.6, NEAR * 1.2, 4.4);
  T(-14, -4, "skim", "Produced-water tank", 2.5, 4.2, NEAR * 1.3, 3.4);
  for (const [x, z] of [[28, 18], [44, 18], [28, 2], [44, 2]]) T(x, z, "tanks", null, 5, 7);
  T(-34, -18, "control", "Control room", 2, 6.5, MID * 0.5, 2.6);
  T(-18, -20, "gasengines", "Gas engines", 1.8, 5, NEAR * 1.3, 2.4, 0, -2.1);
  T(-18, -20, "injpumps", "Injection pumps", 1, 3.6, NEAR * 1.1, 1.6, 12, -2.4);
  T(68, 10, "trucks", "Truck loading bay", 3, 8, MID * 0.5, 4.4);
  T(75, -32, "flare", null, 15, 6);
  T(75, -32, "flare", null, 2, 4, 0, 0, 6);
  T(-31, 3, "testsep", "Test separator", 2.1, 4.5, NEAR * 1.3, 2.6);
  T(-21, 4.5, "chemskid", "Chemical injection", 1.2, 2.8, NEAR * 1.2, 2.2);
  T(55, -6, "lact", "LACT meter skid", 1, 3.8, NEAR * 1.2, 2.2);
  T(-32, 33, "firewater", "Firewater", 3, 6, NEAR * 1.3, 4);

  const lEPF = label("Early Production Facility", "accent", "epf");
  lEPF.position.set(O.x, 30, O.z);
  const lSep = label("3-phase separator", "default", "separator");
  lSep.position.set(O.x - 12, 9, O.z + 14);
  const lTreat = label("Heater treater", "default", "heater");
  lTreat.position.set(O.x + 6, 14, O.z + 14);
  const lTank = label("Crude storage", "default", "tanks");
  lTank.position.set(O.x + 36, 14, O.z + 10);
  const lFlare = label("Flare", "default", "flare");
  lFlare.position.set(O.x + 75, 36, O.z - 32);
  const lFlow = label("Flowline", "default", "flowlineprod");
  lFlow.userData.r = 12;
  lFlow.position.set(60, 4, -40);
  for (const l of [lEPF, lSep, lTreat, lTank, lFlare, lFlow]) {
    group.add(l);
    labels.push(l);
  }

  return {
    group,
    labels,
    focus: new THREE.Vector3(O.x, 6, O.z),
    subseaFocus: null,
    update(a) {
      row.update(a.trees);
      lTree.visible = a.trees.some((t) => t.k >= 1);
      header.visible = a.commission > 0.05;
      jumpers.forEach((g, i) => (g.visible = header.visible && a.trees.some((t) => t.x === SLOTS[i] && t.k >= 1)));
      win.emissiveIntensity = a.night * 1.0;
      for (const { obj, at } of parts) {
        const k = easeOutBack(seg(a.commission, at * 0.85, at * 0.85 + 0.14));
        obj.visible = k > 0.001;
        obj.scale.setScalar(Math.max(0.001, k));
      }
      const built = a.commission >= 1;
      for (const l of [lEPF, lSep, lTreat, lTank, lFlare]) l.visible = built;
      flowline.visible = lFlow.visible = a.commission > 0.1;
      const flowing = a.online && a.oil > 1;
      crude.active = process.active = flowing;
      crude.speed = process.speed = 0.05 + Math.min(0.3, a.oil / 30000);
      crude.mix = a.wc;
      gasLine.active = flowing;
      flare.intensity = flowing ? Math.min(1.2, 0.25 + a.gas * 0.12) : 0;
      crude.update(a.dt);
      process.update(a.dt);
      gasLine.update(a.dt);
      flare.update(a.dt);
      for (const lv of levels) lv.scale.y = Math.max(0.05, a.tankFrac * 10);
      lamps.emissiveIntensity = 0.3 + a.night * 2.4;
      for (const l of lampLights) l.intensity = built ? a.night * 45 : 0;
      for (const h of lampHalos) h.material.opacity = built ? a.night * 0.85 : 0;

      trucks.forEach((tr, i) => {
        tr.visible = a.offload > 0;
        if (!tr.visible) return;
        const u = Math.min(1, Math.max(0, a.offload * 1.6 - i * 0.18));
        // Drive in to the loading bay, then out along the lease road.
        const bay = new THREE.Vector3(O.x + 68, 0.3, O.z + 6 + i * 4);
        const gate = new THREE.Vector3(-70, 0.05, -70);
        if (u < 0.5) tr.position.lerpVectors(gate, bay, smooth(u * 2));
        else tr.position.lerpVectors(bay, new THREE.Vector3(-1100, 0.05, -70), smooth((u - 0.5) * 2));
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* Offshore: wellhead platform / subsea tree, FPSO & shuttle tanker    */
/* ------------------------------------------------------------------ */

function makeFPSO() {
  const g = new THREE.Group();
  const b = new Build();
  b.geo(mat("#33414d", { metal: 0.35, rough: 0.5 }), hullGeo(260, 46, 28, 0.12), 0, -16, 0);
  b.geo(mat(C.hullRed, { metal: 0.3 }), hullGeo(260.6, 46.4, 5, 0.12), 0, -5.5, 0);
  b.geo(WHITE(), hullGeo(260.8, 46.6, 0.5, 0.12), 0, 10.6, 0);
  b.box(mat("#6b4038", { metal: 0.3, rough: 0.8 }), 238, 0.4, 44, -8, 12, 0);
  b.rail([[-126, 12.4, 22.6], [84, 12.4, 22.6]], 1.2, WHITE());
  b.rail([[-126, 12.4, -22.6], [84, 12.4, -22.6]], 1.2, WHITE());
  // Topsides modules: open steel frames with vessels, coolers and pipework inside.
  for (let i = 0; i < 7; i++) {
    const x = -88 + i * 26;
    const floors = 2 + (i % 3 === 1 ? 1 : 0);
    const top = floors * 6;
    for (const sx of [-9, 0, 9]) for (const sz of [-15, 0, 15]) b.box(YELLOW(), 0.6, top + 2, 0.6, x + sx, 12.4, sz);
    for (let f = 0; f <= floors; f++) {
      const y = 14.4 + f * 6;
      b.box(GRATE(), 19.5, 0.3, 31.5, x, y, 0);
      for (const z of [-15.7, 15.7]) {
        b.box(YELLOW(), 19.5, 0.6, 0.4, x, y - 0.4, z);
        b.rail([[x - 9.7, y + 0.3, z], [x + 9.7, y + 0.3, z]], 1.2);
      }
      if (f === floors) break;
      for (const z of [-15, 15]) b.beam(YELLOW(), [x - 9, y, z], [x, y + 6, z], 0.3).beam(YELLOW(), [x + 9, y, z], [x, y + 6, z], 0.3);
      const kind = (i + f) % 4;
      if (kind === 0) {
        b.vessel(WHITE(), 1.9, 12, x, y + 2.6, 8, "x", false);
        b.vessel(WHITE(), 1.9, 12, x, y + 2.6, -8, "x", false);
      } else if (kind === 1) {
        for (const z of [-10, -3, 4, 11]) b.cyl(mat("#d8d2c4", { metal: 0.4 }), 1.3, 5, x - 5, y + 0.2, z, 1.3, 22);
        b.cabin(mat("#3c7a55"), 8, 3.4, 7, x + 4, y + 0.3, 6, {});
      } else if (kind === 2) {
        for (const z of [-9, 0, 9]) b.hcyl(mat("#8e9499"), 1.5, 14, x, y + 2.4, z, "x", 22);
      } else {
        b.cabin(WHITE(), 14, 4.6, 12, x, y + 0.3, 7, {});
        b.vessel(mat("#4f7d95"), 1.6, 9, x, y + 2.4, -8, "x", false);
      }
    }
    for (const k of [-4, 4]) b.cyl(STEEL(), 0.35, 4 + (i % 2) * 4, x + k, 14.6 + top, 4, 0.35, 12);
  }
  // Main pipe rack down the centre.
  for (let k = 0; k < 7; k++) b.hcyl([STEEL(), mat("#b8b04a"), mat("#3f7a46"), RED()][k % 4], 0.35, 190, -10, 13.6 + (k % 2) * 1, 18 + k * 0.5 - 1.5, "x", 12);
  // Flare tower.
  const fx = -100;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.rod(WHITE(), [fx + sx * 2.6, 12.4, 18 + sz * 2.6], [fx + sx * 0.8, 60, 18 + sz * 0.8], 0.22, 8);
  for (let k = 0; k < 9; k++) {
    const u = k / 9;
    const w = (k + 1) / 9;
    const r1 = 2.6 - 1.8 * u;
    const r2 = 2.6 - 1.8 * w;
    const y1 = 12.4 + 47.6 * u;
    const y2 = 12.4 + 47.6 * w;
    for (const s of [-1, 1]) {
      b.rod(RED(), [fx - r1, y1, 18 + s * r1], [fx + r2, y2, 18 + s * r2], 0.1, 5);
      b.rod(RED(), [fx + s * r1, y1, 18 - r1], [fx + s * r2, y2, 18 + r2], 0.1, 5);
      b.rod(WHITE(), [fx - r1, y1, 18 + s * r1], [fx + r1, y1, 18 + s * r1], 0.09, 5);
    }
  }
  b.cyl(STEEL(), 0.3, 48, fx, 12.4, 18, 0.3, 12);
  // Turret with swivel stack at the bow.
  b.cyl(mat("#d0a51f", { metal: 0.4 }), 8, 19, 108, 1, 0, 8, 36);
  b.cyl(WHITE(), 4.5, 9, 108, 20, 0, 3.2, 28);
  for (let k = 0; k < 5; k++) b.torus(STEEL(), 4.7 - k * 0.25, 0.3, 108, 21 + k * 1.8, 0, "y", 28);
  lifeboat(b, -112, 12.6, 23, 1);
  lifeboat(b, -112, 12.6, -23, -1);
  g.add(b.done());
  // Accommodation block at the stern.
  const long = windowWall(11, 7);
  const side = windowWall(20, 7);
  const roof = mat("#c9cbc6", { metal: 0.2, rough: 0.7 });
  const lq = new THREE.Mesh(new THREE.BoxGeometry(20, 22, 38), [side, side, roof, roof, long, long]);
  lq.position.set(-118, 23.6, 0);
  lq.castShadow = true;
  g.add(lq);
  const lamps = fresh("#fff6d8", { emissive: "#fff1c2", ei: 1 });
  const hd = helideck(12, lamps);
  hd.position.set(-120, 40.2, 0);
  g.add(hd);
  const cr = [crane(34, 0.55), crane(34, 0.7)];
  cr[0].group.position.set(-62, 12.4, 20.5);
  cr[1].group.position.set(44, 12.4, -20.5);
  for (const c of cr) {
    c.group.scale.y = 1;
    c.slew.position.y = 24;
    const post = new Build();
    post.cyl(WHITE(), 1.5, 24, 0, 0, 0, 1.3, 20);
    c.group.add(post.done());
    g.add(c.group);
  }
  cr[0].slew.rotation.y = 2.2;
  cr[1].slew.rotation.y = -1.1;
  const flame = new Flame(280, 1.6);
  flame.object.position.set(-100, 61, 18);
  g.add(flame.object);
  return { g, flame, walls: [long, side] };
}

function makeShuttle() {
  const b = new Build();
  b.geo(mat("#7a2a24", { metal: 0.3, rough: 0.5 }), hullGeo(220, 40, 22, 0.15), 0, -10, 0);
  b.geo(mat("#22272c", { metal: 0.3 }), hullGeo(220.6, 40.4, 5, 0.15), 0, 7, 0);
  b.box(mat("#5d6a61", { metal: 0.3, rough: 0.8 }), 196, 0.4, 38, -8, 12, 0);
  for (let k = -1; k <= 1; k++) b.hcyl(STEEL(), 0.5, 160, 4, 13.6, k * 1.6, "x", 12);
  for (let x = -60; x <= 70; x += 14) {
    b.box(DARK(), 0.6, 1.4, 6, x, 12.4, 0);
    for (const s of [-12, 12]) b.cyl(YELLOW(), 0.8, 1, x, 12.4, s, 0.8, 16);
  }
  for (const s of [-19.4, 19.4]) b.rail([[-104, 12.4, s], [70, 12.4, s]], 1.2, WHITE());
  b.cyl(YELLOW(), 1.2, 9, 4, 12.4, 6, 1, 18);
  b.beam(YELLOW(), [4, 21, 6], [26, 25, 6], 0.8);
  const glass = mat("#1c2a33", { metal: 0.6, rough: 0.12 });
  for (let k = 0; k < 5; k++) {
    b.box(WHITE(), 18 - k, 3.8, 32 - k * 2, -92, 12.4 + k * 3.8, 0);
    b.box(glass, 18.1 - k, 0.8, (32 - k * 2) * 0.94, -92, 14.4 + k * 3.8, 0);
  }
  b.box(WHITE(), 6, 2.6, 42, -86, 31.4, 0);
  b.box(glass, 6.1, 1.1, 40, -86, 32.2, 0);
  b.cyl(mat("#7a2a24"), 3, 10, -104, 22, 0, 2.6, 22);
  return b.done();
}

export function makeOffshoreFacility(env: Env): Facility {
  const group = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const sea = env === "shallow" ? -36.6 : -150;
  const FP = env === "shallow" ? new THREE.Vector3(330, 0, -240) : new THREE.Vector3(420, 0, -300);
  const heading = Math.atan2(-FP.z, FP.x) + Math.PI;

  // Well end: wellhead platform (shelf) or subsea tree (deep).
  let wellTop = new THREE.Vector3(0, sea + 6, 0);
  const platform = new THREE.Group();
  let rov: THREE.Group | null = null;
  const row = treeRow(env === "shallow" ? surfaceTree : subseaTree, env === "shallow" ? 18.7 : sea, env === "shallow" ? 14 : 60, env === "shallow" ? "tree" : "subseatree");
  if (env === "shallow") {
    // Four-leg jacket carrying a deck wide enough for every slot.
    const b = new Build();
    const cx = (SLOTS[0] + SLOTS[3]) / 2;
    const paint = mat(C.yellow, { metal: 0.4, rough: 0.5 });
    const H = 17.4 - sea;
    const leg = (u: number, sx: number, sz: number): [number, number, number] => [cx + sx * (21 - 5 * u), sea + H * u, sz * (12 - 4 * u)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.rod(paint, leg(0, sx, sz), leg(1, sx, sz), 0.75, 16);
      b.cyl(DARK(), 1.1, 5, leg(0, sx, sz)[0], sea - 1, leg(0, sx, sz)[2], 1.1, 16);
    }
    const n = 4;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const w = (i + 1) / n;
      const flip = i % 2 ? -1 : 1;
      for (const sz of [-1, 1]) {
        b.rod(paint, leg(u, -1, sz), leg(u, 1, sz), 0.34, 10);
        b.rod(paint, leg(u, -flip, sz), leg(w, flip, sz), 0.34, 10);
      }
      for (const sx of [-1, 1]) {
        b.rod(paint, leg(u, sx, -1), leg(u, sx, 1), 0.34, 10);
        b.rod(paint, leg(u, sx, -flip), leg(w, sx, flip), 0.34, 10);
      }
    }
    // Conductors, decks, boat landing and equipment.
    for (const x of SLOTS) b.cyl(DARK(), 0.6, 18.4 - sea, x, sea, 0, 0.6, 16);
    for (const y of [10.5, 17.4]) {
      b.box(GRATE(), 38, 0.3, 19, cx, y, 0);
      for (const z of [-9.4, 9.4]) b.box(paint, 38, 1, 0.6, cx, y - 1, z);
      b.rail([[cx - 19, y + 0.3, 9.5], [cx + 19, y + 0.3, 9.5], [cx + 19, y + 0.3, -9.5], [cx - 19, y + 0.3, -9.5], [cx - 19, y + 0.3, 9.5]]);
    }
    b.stairs([cx - 16, 10.8, 7.6], [cx - 8, 17.4, 7.6], 1);
    b.box(paint, 10, 0.5, 3, cx + 8, 1.5, 12.6);
    for (const k of [4, 12]) {
      b.rod(paint, [cx + k, 1.7, 13.6], [cx + k, 3.9, 9.1], 0.2, 10);
      b.rod(paint, [cx + k, 1.7, 11.4], [cx + k, 3.9, 9.1], 0.2, 10);
    }
    for (const k of [4, 8, 12]) b.rod(RUBBER(), [cx + k, -1.5, 14.4], [cx + k, 4, 14.4], 0.28, 10);
    b.cabin(WHITE(), 8, 3.4, 4.4, cx - 12, 17.7, -6, {});
    b.vessel(WHITE(), 1, 6, cx + 11, 19.6, -6.4, "x");
    b.hcyl(STEEL(), 0.25, 30, cx, 18.4, -3, "x", 14);
    for (const x of SLOTS) b.pipe(STEEL(), [[x + 1.75, 22.6, 0], [x + 2.6, 22.6, 0], [x + 2.6, 18.4, 0], [x + 2.6, 18.4, -3]], 0.13);
    platform.add(b.done());
    const lamps = fresh("#fff6d8", { emissive: "#fff1c2", ei: 1 });
    const hd = helideck(7.5, lamps);
    hd.position.set(cx - 12, 27, -6);
    platform.add(hd);
    platform.add(row.group);
    tag(platform, "platform", null, cx, 6, 0, { r: 20 });
    tag(platform, "platform", null, cx, sea * 0.5, 0, { r: 22 });
    tag(hd, "helideck", "Helideck", 0, 1, 0, { r: 7, range: NEAR * 1.4, ly: 1 });
    group.add(platform);
    wellTop = new THREE.Vector3(2, 18, 0);
  } else {
    // Subsea template with four slots.
    const b = new Build();
    const cx = (SLOTS[0] + SLOTS[3]) / 2;
    for (const z of [-4, 4]) b.hcyl(YELLOW(), 0.45, 36, cx, sea + 0.5, z, "x", 14);
    for (let x = cx - 18; x <= cx + 18; x += 6) b.rod(YELLOW(), [x, sea + 0.5, -4], [x, sea + 0.5, 4], 0.3, 10);
    for (const sx of [-18, 18]) for (const z of [-4, 4]) b.cyl(DARK(), 1.1, 4, cx + sx, sea - 2, z, 1.1, 18);
    for (const x of SLOTS) b.cyl(STEEL(), 0.8, 1, x, sea, 0, 0.8, 20);
    platform.add(b.done());
    group.add(platform, row.group);
    tag(platform, "subseatree", null, cx, sea + 1.5, 0, { r: 14 });
    rov = makeROV();
    group.add(rov);
    tag(rov, "rov", "ROV", 0, 1, 0, { r: 3.5, range: NEAR, ly: 2.4 });
    wellTop = new THREE.Vector3(0, sea + 4, 0);
  }
  const lTree = label(env === "shallow" ? "Wellhead platform" : "Subsea template & trees", "accent", env === "shallow" ? "platform" : "subseatree");
  lTree.position.copy(wellTop).add(new THREE.Vector3(6, 10, 0));
  group.add(lTree);
  labels.push(lTree);

  // Flowline on the seabed, then a riser up to the FPSO turret.
  const turretWorld = new THREE.Vector3(FP.x + Math.cos(heading) * 118, 0, FP.z - Math.sin(heading) * 118);
  const pts: THREE.Vector3[] = [];
  if (env === "shallow") pts.push(wellTop.clone(), new THREE.Vector3(8, 6, 4), new THREE.Vector3(10, sea + 1, 8));
  else pts.push(wellTop.clone(), new THREE.Vector3(10, sea + 1, -6));
  const seabedEnd = turretWorld.clone().multiplyScalar(0.72);
  seabedEnd.y = sea + 1;
  pts.push(new THREE.Vector3(seabedEnd.x * 0.5, sea + 1, seabedEnd.z * 0.5), seabedEnd);
  // Lazy-wave riser.
  for (let k = 1; k <= 6; k++) {
    const u = k / 6;
    const p = new THREE.Vector3().lerpVectors(seabedEnd, turretWorld, u);
    p.y = THREE.MathUtils.lerp(sea + 1, -4, Math.pow(u, 0.7)) + Math.sin(u * Math.PI) * (env === "deep" ? 30 : 6);
    pts.push(p);
  }
  const flowline = pipeAlong(pts, env === "deep" ? 0.9 : 0.6, mat("#30343a", { metal: 0.6 }));
  group.add(flowline);
  const crude = new Stream(220, 2.2, polyline(pts));
  crude.color.set("#39e07d");
  crude.color2 = new THREE.Color("#4aa3ff");
  group.add(crude.points);
  const lFlow = label(env === "deep" ? "Flowline & lazy-wave riser" : "Subsea pipeline & riser", "default", "prodriser");
  lFlow.userData.r = 30;
  lFlow.position.copy(seabedEnd).add(new THREE.Vector3(0, 10, 0));
  group.add(lFlow);
  labels.push(lFlow);

  const { g: fpso, flame, walls } = makeFPSO();
  fpso.rotation.y = heading;
  group.add(fpso);
  const lF = label("FPSO · floating production, storage & offloading", "accent", "fpso");
  tag(fpso, "fpso", null, 0, 0, 0, { r: 70 });
  tag(fpso, "fpso", "Process topsides", -10, 22, 0, { r: 40, range: MID * 1.2, ly: 6 });
  tag(fpso, "turret", "Turret", 114, 12, 0, { r: 16, range: MID * 1.2, ly: 8 });
  tag(fpso, "flare", null, -100, 40, 18, { r: 14 });
  lF.position.set(0, 80, 0);
  fpso.add(lF);
  labels.push(lF);
  const shuttle = makeShuttle();
  group.add(shuttle);
  const hawser = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.4), mat("#e8e3d0"));
  group.add(hawser);
  const lS = label("Shuttle tanker", "default", "shuttle");
  tag(shuttle, "shuttle", null, 0, 4, 0, { r: 60 });
  lS.position.set(0, 40, 0);
  shuttle.add(lS);
  labels.push(lS);
  const sternDir = new THREE.Vector3(-Math.cos(heading), 0, Math.sin(heading));
  const fpsoLamps: THREE.PointLight[] = [];
  const fpsoHalos: THREE.Sprite[] = [];
  for (const x of [-80, 0, 80]) {
    const l = new THREE.PointLight("#ffe7b0", 0, 160, 1);
    l.position.set(x, 30, 0);
    fpso.add(l);
    fpsoLamps.push(l);
    for (const z of [-20, 20]) {
      const h = halo("#ffe2a8", 14);
      h.position.set(x, 26, z);
      fpso.add(h);
      fpsoHalos.push(h);
    }
  }

  return {
    group,
    labels,
    focus: FP.clone().setY(20),
    subseaFocus: env === "deep" ? new THREE.Vector3(0, sea + 6, 0) : null,
    update(a) {
      const first = a.trees[0]?.k ?? 0;
      const running = a.trees.find((x) => x.k > 0 && x.k < 1);
      row.update(a.trees);
      if (env === "shallow") {
        platform.visible = first > 0;
        platform.position.y = (1 - smooth(first)) * -80;
      } else {
        platform.visible = a.trees.length > 0 || a.rigged;
        if (rov) {
          rov.visible = Boolean(running);
          const x = running?.x ?? 0;
          rov.position.set(x + 12 + Math.sin(a.t * 0.7) * 2, sea + 8 + Math.sin(a.t * 1.3), 10 + Math.cos(a.t * 0.5) * 3);
          rov.lookAt(x, sea + 4, 0);
        }
      }
      lTree.visible = first >= 1;
      for (const w of walls) w.emissiveIntensity = a.night * 0.9;

      const c = a.commission;
      fpso.visible = c > 0;
      const arrive = smooth(seg(c, 0, 0.7));
      fpso.position.copy(FP).addScaledVector(sternDir, (1 - arrive) * 900);
      fpso.position.y = Math.sin(a.t * 0.4) * 0.6;
      fpso.rotation.z = Math.sin(a.t * 0.33) * 0.008;
      flowline.visible = lFlow.visible = c > 0.7;
      lF.visible = c > 0.2;

      const flowing = a.online && a.oil > 1;
      crude.active = flowing;
      crude.speed = 0.04 + Math.min(0.25, a.oil / 60000);
      crude.mix = a.wc;
      crude.update(a.dt);
      flame.intensity = flowing ? Math.min(1.3, 0.3 + a.gas * 0.06) : c >= 1 ? 0.12 : 0;
      flame.update(a.dt);
      for (const l of fpsoLamps) l.intensity = c >= 1 ? a.night * 110 : 0;
      for (const h of fpsoHalos) h.material.opacity = c >= 1 ? a.night * 0.85 : 0;

      // Shuttle tanker: approach, hook up in tandem, load, leave.
      const o = a.offload;
      shuttle.visible = hawser.visible = o > 0;
      if (o > 0) {
        const stern = fpso.position.clone().addScaledVector(sternDir, 130);
        const station = stern.clone().addScaledVector(sternDir, 210);
        const far = station.clone().addScaledVector(sternDir, 1200);
        const pos = o < 0.25 ? far.clone().lerp(station, smooth(o / 0.25)) : o > 0.85 ? station.clone().lerp(far, smooth((o - 0.85) / 0.15)) : station;
        shuttle.position.copy(pos);
        shuttle.position.y = Math.sin(a.t * 0.5 + 1) * 0.5;
        shuttle.rotation.y = heading;
        hawser.visible = o > 0.25 && o < 0.85;
        const mid = stern.clone().lerp(station, 0.5);
        hawser.position.set(mid.x, 6, mid.z);
        hawser.rotation.y = heading;
        hawser.scale.x = stern.distanceTo(station) - 110;
      }
    },
  };
}
