import * as THREE from "three";
import type { StageId } from "@/lib/field/model";
import { SLOTS } from "@/lib/field/wells";
import { B, C, Cy, FAR, Flame, Hc, MID, NEAR, easeOutBack, fresh, hullGeo, label, mat, seg, smooth, tag, triLeg } from "./kit";
import { FISH_TOOLS, batchMixer, bulkTank, casingTong, cementUnit, centrifuge, cuttingsBin, fishingRack, floatCrates, gasTrap, hopper, hydrocyclones, pallets, tripTank } from "./plant";
import {
  BLUE,
  Build,
  DARK,
  GRATE,
  Hose,
  ORANGE,
  RED,
  RUBBER,
  STEEL,
  WHITE,
  YELLOW,
  accumulator,
  bopStack,
  chokeManifold,
  crane,
  gasBuster,
  genset,
  helideck,
  lifeboat,
  mudPump,
  shaker,
  signMat,
  subseaBop,
  windowWall,
} from "./parts";
import { DrillPackage, RigLights, type DrillFloorInput } from "./derrick";

export type RigInput = {
  t: number;
  dt: number;
  night: number;
  p: (id: string) => number;
  done: (id: string) => boolean;
  stage: StageId;
  blockFrac: number;
  rpm: number;
  stringIn: boolean;
  alarm: boolean;
  testFlare: number;
  seabedY: number;
  /** Where the rig stands along the row of slots, scene units. */
  slotX: number;
  /** Share of the drill string standing in the derrick. */
  racked: number;
  casing: boolean;
  tripping: boolean;
  jar: number;
};

export type Rig = {
  root: THREE.Group;
  /** World objects that do not move with the rig (mooring, anchors). */
  world: THREE.Group;
  labels: THREE.Object3D[];
  /** Returns the drill floor height (world y). */
  update(a: RigInput): number;
  /** Camera focus point for the rig floor view. */
  focus(): THREE.Vector3;
};

const floorInput = (a: RigInput, stringIn: boolean): DrillFloorInput => ({
  t: a.t,
  dt: a.dt,
  frac: a.stringIn ? a.blockFrac : 0.9,
  rpm: a.rpm,
  stringIn,
  racked: a.racked,
  casing: a.casing,
  tripping: a.tripping,
  jar: a.jar,
  busy: a.stringIn,
});

/** Pipe or cable stretched between two points that may move. */
class Link {
  readonly mesh: THREE.Mesh;
  constructor(r: number, m: THREE.Material, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, 1, seg);
    g.translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = true;
  }
  set(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a);
    this.mesh.position.copy(a);
    this.mesh.scale.y = Math.max(0.01, d.length());
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
}

/** Joints of drill pipe (or casing) lying on a rack, along z. */
function pipesOnRack(b: Build, m: THREE.Material, x: number, y: number, z: number, n: number, rows: number, r: number, len: number) {
  for (let k = 0; k < rows; k++)
    for (let i = 0; i < n - k; i++) {
      const px = x + (i - (n - 1 - k) / 2) * r * 2.15;
      const py = y + r + k * r * 1.9;
      b.hcyl(m, r, len, px, py, z, "z", 8);
      b.hcyl(STEEL(), r * 1.28, 0.35, px, py, z + len / 2 - 0.2, "z", 8);
    }
}

/* ----- site safety furniture ----- */

/** Fire point: red post with a sign and a dry-powder extinguisher on its bracket. Faces +z. */
function firePoint(b: Build, x: number, y: number, z: number, ry = 0) {
  b.at(x, y, z, ry, () => {
    b.rod(RED(), [0, 0, 0], [0, 1.85, 0], 0.045, 8);
    b.box(signMat(["FIRE", "EXTINGUISHER"], "#c62828"), 0.5, 0.3, 0.025, 0, 1.55, 0.05);
    b.box(DARK(), 0.2, 0.05, 0.14, 0, 0.55, 0.08);
    b.cyl(RED(), 0.085, 0.55, 0, 0.6, 0.15, 0.085, 12);
    b.cyl(DARK(), 0.028, 0.08, 0, 1.15, 0.15, 0.028, 8);
    b.box(DARK(), 0.15, 0.025, 0.04, 0.03, 1.23, 0.15);
    b.box(WHITE(), 0.12, 0.16, 0.005, 0, 0.82, 0.236);
    b.pipe(RUBBER(), [[0.05, 1.18, 0.15], [0.14, 1.05, 0.2], [0.12, 0.75, 0.24]], 0.012, 5);
  });
}

/** Plumbed emergency shower and eyewash with its sign. Faces +z. */
function eyewash(b: Build, x: number, y: number, z: number, ry = 0) {
  const green = mat("#1f8a4c", { metal: 0.4, rough: 0.45 });
  const yel = mat("#e9c21b", { metal: 0.2, rough: 0.4 });
  b.at(x, y, z, ry, () => {
    b.box(green, 0.5, 0.06, 0.5, 0, 0, 0);
    b.rod(green, [0, 0, 0], [0, 2.35, 0], 0.04, 8);
    b.rod(green, [0, 2.3, 0], [0, 2.3, 0.5], 0.03, 6);
    b.cyl(yel, 0.22, 0.08, 0, 2.18, 0.55, 0.12, 16);
    b.rod(green, [0, 0.95, 0], [0, 0.95, 0.32], 0.03, 6);
    b.cyl(yel, 0.1, 0.1, 0, 0.92, 0.38, 0.2, 16);
    b.rod(STEEL(), [0.05, 2.25, 0.4], [0.05, 1.5, 0.4], 0.008, 4);
    b.box(yel, 0.05, 0.12, 0.05, 0.05, 1.42, 0.4);
    b.box(signMat(["EMERGENCY", "SHOWER & EYEWASH"], "#1f8a4c"), 0.6, 0.32, 0.025, 0, 2.48, 0);
  });
}

/** A sign board on two posts. Faces +z. */
function signBoard(b: Build, lines: string[], bg: string, x: number, z: number, ry = 0, w = 1.6, h = 0.8, fg = "#ffffff") {
  const post = mat("#8c9094", { metal: 0.6 });
  b.at(x, 0, z, ry, () => {
    for (const s of [-1, 1]) b.rod(post, [s * w * 0.4, 0, -0.03], [s * w * 0.4, 1.2 + h, -0.03], 0.035, 6);
    b.box(signMat(lines, bg, fg, 512, Math.round((512 * h) / w)), w, h, 0.03, 0, 1.2, 0);
  });
}

export function makeTruck(cargo: "flat" | "tank" | "box" = "flat", color = C.white) {
  const b = new Build();
  const paint = mat(color, { metal: 0.4, rough: 0.35 });
  const glass = mat("#1c2a33", { metal: 0.6, rough: 0.12 });
  // Tractor, facing +z.
  b.box(DARK(), 0.9, 0.35, 15, 0, 0.75, -1.2);
  b.box(paint, 2.4, 1.25, 2, 0, 0.95, 5.6);
  b.box(paint, 2.4, 1.1, 1.75, 0, 2.2, 5.35);
  b.box(glass, 2.1, 0.75, 0.1, 0, 2.35, 6.25);
  b.box(glass, 2.46, 0.6, 0.9, 0, 2.4, 5.6);
  b.box(DARK(), 2.3, 0.8, 0.12, 0, 0.95, 6.62);
  b.box(STEEL(), 2.5, 0.35, 0.3, 0, 0.55, 6.65);
  for (const s of [-1, 1]) {
    b.cyl(STEEL(), 0.1, 2.6, s * 1.15, 1.3, 4.3, 0.1, 10);
    b.hcyl(STEEL(), 0.36, 1.3, s * 1.0, 0.95, 3.4, "z", 14);
  }
  if (cargo === "tank") {
    b.vessel(mat("#c9ced2", { metal: 0.85, rough: 0.22 }), 1.2, 8.6, 0, 2.3, -2.4, "z", false);
    for (let k = -3; k <= 3; k++) b.hcyl(STEEL(), 1.23, 0.08, 0, 2.3, -2.4 + k * 1.25, "z", 22);
    b.box(GRATE(), 0.7, 0.08, 7.6, 0, 3.5, -2.4);
    for (const k of [-4.6, -2.4, -0.2]) b.cyl(DARK(), 0.3, 0.2, 0, 3.5, k, 0.3, 12);
  } else if (cargo === "box") b.at(0, 0, -2.4, Math.PI / 2, () => b.cabin(RED(), 9, 2.6, 2.4, 0, 1.15, 0, { door: false }));
  else {
    b.box(DARK(), 2.5, 0.22, 10.5, 0, 1.15, -2.6);
    pipesOnRack(b, mat("#6a5a4a", { metal: 0.6, rough: 0.5 }), 0, 1.4, -2.6, 9, 4, 0.11, 9.6);
    for (const z of [-6, -2.6, 0.8]) for (const s of [-1, 1]) b.box(YELLOW(), 0.08, 1, 0.1, s * 1.22, 1.3, z);
  }
  for (const z of [5.7, 2.7, 1.55, -4.8, -6, -7.2])
    for (const s of [-1, 1]) {
      b.hcyl(RUBBER(), 0.52, z > 5 ? 0.32 : 0.58, s * 1.05, 0.52, z, "x", 18);
      b.hcyl(STEEL(), 0.26, 0.04, s * (z > 5 ? 1.23 : 1.36), 0.52, z, "x", 12);
    }
  return b.done();
}

/* ------------------------------------------------------------------ */
/* Land rig                                                            */
/* ------------------------------------------------------------------ */

export function makeLandRig(): Rig {
  const root = new THREE.Group();
  const world = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const lights = new RigLights();
  const FLOOR = 10.3;

  /* ----- location: gravel pad and the cellar shared by every slot ----- */
  const padB = new Build();
  const gravel = mat(C.gravel, { metal: 0, rough: 1 });
  const L = SLOTS[0] - 4;
  const R = SLOTS[SLOTS.length - 1] + 4;
  // The pad, with an opening over the cellar trench.
  padB.box(gravel, 126, 0.6, 92.5, 0, -0.3, -49.2);
  padB.box(gravel, 63 + L, 0.6, 9, -63 + (63 + L) / 2, -0.3, 1.5);
  padB.box(gravel, 63 - R, 0.6, 9, R + (63 - R) / 2, -0.3, 1.5);
  padB.box(gravel, R - L, 0.6, 3, (L + R) / 2, -0.3, 4.5);
  const conc = mat(C.concrete, { metal: 0, rough: 0.95 });
  for (const z of [-2.8, 2.8]) padB.box(conc, R - L, 2.6, 0.35, (L + R) / 2, -2.05, z);
  for (const x of [L, R]) padB.box(conc, 0.35, 2.6, 5.9, x, -2.05, 0);
  padB.box(mat("#4a4843", { metal: 0, rough: 0.9 }), R - L, 0.2, 5.6, (L + R) / 2, -2.15, 0);
  // Skid rails either side of the trench, and a gravel skirt at the cut edge.
  for (const z of [-5.2, 5.2]) {
    padB.box(DARK(), R - L + 22, 0.35, 1.1, (L + R) / 2, 0.3, z);
    padB.box(STEEL(), R - L + 22, 0.1, 0.5, (L + R) / 2, 0.65, z);
  }
  const pad = padB.done();
  pad.children.forEach((m) => (m.castShadow = false));
  root.add(pad);

  const slotB = new Build();
  for (const x of SLOTS) {
    slotB.cyl(DARK(), 0.75, 1.5, x, -2.1, 0, 0.75, 22);
    slotB.cyl(STEEL(), 0.95, 0.18, x, -0.65, 0, 0.95, 22);
  }
  for (const x of SLOTS) slotB.rail([[x - 3.4, 0.35, -3.1], [x + 3.4, 0.35, -3.1]], 1);
  const conductors = slotB.done();
  root.add(conductors);

  const parts: { obj: THREE.Object3D; at: number }[] = [];
  const add = (obj: THREE.Object3D, at: number, x = 0, y = 0.3, z = 0, parent: THREE.Object3D = root) => {
    obj.position.set(x, y, z);
    parent.add(obj);
    parts.push({ obj, at });
    return obj;
  };
  const make = (fn: (b: Build) => void) => {
    const b = new Build();
    fn(b);
    return b.done();
  };

  /* ----- everything that walks from slot to slot ----- */
  const pkg = new THREE.Group();
  root.add(pkg);
  const sub = BLUE();
  add(
    make((b) => {
      for (const z of [-5.2, 5.2]) {
        // Box-frame sides with bracing, standing on walking feet.
        b.box(sub, 15, 0.7, 2, 0, 0.5, z);
        b.box(sub, 15, 0.7, 2, 0, 8.6, z);
        for (let x = -7; x <= 7; x += 3.5) {
          for (const k of [-0.75, 0.75]) b.box(sub, 0.4, 8, 0.4, x, 1, z + k);
          if (x < 7) {
            b.beam(sub, [x, 1.2, z - 0.75], [x + 3.5, 8.6, z - 0.75], 0.24);
            b.beam(sub, [x + 3.5, 1.2, z + 0.75], [x, 8.6, z + 0.75], 0.24);
          }
        }
        for (const x of [-6, 6]) {
          b.cyl(YELLOW(), 0.5, 1, x, -0.05, z + (z > 0 ? 1.5 : -1.5), 0.5, 16);
          b.cyl(STEEL(), 0.85, 0.18, x, -0.2, z + (z > 0 ? 1.5 : -1.5), 0.85, 18);
          b.cyl(STEEL(), 0.25, 0.8, x, 0.9, z + (z > 0 ? 1.5 : -1.5), 0.25, 12);
        }
      }
      for (const x of [-7, 0, 7]) b.box(sub, 0.5, 0.6, 9.5, x, 8.8, 0);
      // BOP handling crane beam under the floor.
      b.box(YELLOW(), 13, 0.35, 0.3, 0, 8.5, 1.4);
      for (const x of [-2.4, 2.4]) b.box(YELLOW(), 0.5, 0.45, 0.6, x, 8.1, 1.4);
    }),
    0.04,
    0,
    0.3,
    0,
    pkg,
  );
  const spec = {
    kind: "mast" as const,
    height: 44,
    floorW: 15,
    floorD: 13,
    paint: mat("#dcddd8", { metal: 0.35, rough: 0.45 }),
    accent: mat(C.orange, { metal: 0.4, rough: 0.45 }),
    // Where the two stairways land.
    openings: [
      { side: 1 as const, z: 3.2, w: 1.6 },
      { side: -1 as const, z: 3.6, w: 1.5 },
    ],
  };
  const drill = new DrillPackage(spec, lights);
  add(drill.floor, 0.12, 0, FLOOR, 0, pkg);
  add(
    make((b) => {
      // Stairs to the floor, V-door ramp, catwalk and pipe racks on both sides.
      b.stairs([19, 0, 3.2], [7.6, FLOOR - 0.3, 3.2], 1.2);
      b.stairs([-19, 0, 3.6], [-7.6, FLOOR - 0.3, 3.6], 1.1);
      b.beam(DARK(), [-0.9, FLOOR - 0.4, -6.6], [-0.9, 1.6, -15], 0.3);
      b.beam(DARK(), [0.9, FLOOR - 0.4, -6.6], [0.9, 1.6, -15], 0.3);
      for (let k = 0; k <= 12; k++) {
        const u = k / 12;
        b.box(GRATE(), 1.9, 0.08, 0.75, 0, FLOOR - 0.35 + (1.6 - FLOOR + 0.35) * u, -6.6 - 8.4 * u);
      }
      b.box(DARK(), 2.2, 0.5, 21, 0, 0.9, -25.5);
      b.box(GRATE(), 2.1, 0.08, 21, 0, 1.4, -25.5);
      for (let z = -16; z > -36; z -= 4) for (const s of [-0.9, 0.9]) b.box(DARK(), 0.25, 0.95, 0.25, s, 0, z);
      for (const s of [-1, 1]) {
        for (const z of [-18.5, -22.5, -26.5]) {
          b.box(DARK(), 8.6, 0.3, 0.35, s * 5.8, 0.95, z);
          for (const k of [2, 5.8, 9.6]) b.box(DARK(), 0.35, 0.95, 0.5, s * k, 0, z);
          b.box(YELLOW(), 0.16, 1.2, 0.2, s * 10, 1, z);
        }
      }
      pipesOnRack(b, mat("#6f665c", { metal: 0.65, rough: 0.45 }), 5.6, 1.25, -22.5, 26, 4, 0.085, 9.5);
      pipesOnRack(b, mat("#5f6e62", { metal: 0.55, rough: 0.5 }), -5.2, 1.25, -22.5, 14, 3, 0.2, 11.5);
      pipesOnRack(b, mat("#8b8f92", { metal: 0.8, rough: 0.35 }), -9.3, 1.25, -22.5, 4, 1, 0.12, 9.4);
      b.person(1.9, 0, -16.5, 2.6, ORANGE(), YELLOW());
      b.person(-2.2, 0, -30, 0.6, ORANGE(), RED(), "work");
      b.person(9, 0, 7.6, -2.4, mat("#25476f", { metal: 0, rough: 0.8 }), WHITE());
      // Fire points at the foot of both stairways.
      firePoint(b, 20.5, 0, 4.4);
      firePoint(b, -20.4, 0, 2.3);
    }),
    0.3,
    0,
    0.3,
    0,
    pkg,
  );
  const escape = add(
    make((b) => {
      // Derrickman's escape line: from the mast above the racking board, sagging down to a
      // ground anchor well clear of the rig, with the trolley parked at the top.
      const top: [number, number, number] = [-2.7, FLOOR + 26.4, -2.6];
      const end: [number, number, number] = [-20, 1.1, -42];
      const line: [number, number, number][] = [];
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        line.push([top[0] + (end[0] - top[0]) * u, top[1] + (end[1] - top[1]) * u - 2.2 * 4 * u * (1 - u), top[2] + (end[2] - top[2]) * u]);
      }
      b.pipe(DARK(), line, 0.018, 4);
      b.box(YELLOW(), 0.25, 0.3, 0.18, top[0] - 0.4, top[1] - 0.55, top[2] - 0.5);
      b.box(mat("#8f8d86", { metal: 0, rough: 0.95 }), 1.4, 0.8, 1.4, end[0], 0, end[2]);
      b.rod(STEEL(), [end[0], 0.8, end[2]], end, 0.05, 6);
      b.box(signMat(["ESCAPE LINE", "KEEP CLEAR"], "#f1c40f", "#1a1a1a"), 0.8, 0.4, 0.03, end[0], 0.85, end[2] + 0.72);
    }),
    0.3,
    0,
    0.3,
    0,
    pkg,
  );
  // Mast on a hinge at the back of the floor.
  const pivot = new THREE.Group();
  drill.tower.position.set(0, 0, 3.4);
  pivot.add(drill.tower);
  add(pivot, 0.2, 0, FLOOR, -3.4, pkg);

  const bop = bopStack(0);
  pkg.add(bop);
  tag(bop, "bop", null, 0, 4, 0, { r: 3.4 });
  for (const z of [-5.2, 5.2]) tag(pkg, "substructure", z > 0 ? "Substructure" : null, 0, 4.6, z, { r: 4.5, range: NEAR * 0.8, ly: 1.2 });
  tag(pkg, "catwalk", "Catwalk & V-door", 0, 1.6, -17, { r: 2.6, range: NEAR * 0.7, ly: 1 });
  tag(pkg, "piperack", "Drill pipe", 5.8, 1.6, -22.5, { r: 4, range: NEAR * 0.8, ly: 1 });
  tag(pkg, "casing", "Casing", -5.6, 1.7, -22.5, { r: 4, range: NEAR * 0.8, ly: 1 });

  /* ----- stationary plant ----- */
  const tank = mat("#3f6f8d", { metal: 0.4, rough: 0.5 });
  const mud = mat("#5b4630", { metal: 0.1, rough: 0.25 });
  const tanks = [-5, -9.6, -14.2].map((z, i) =>
    add(
      make((b) => {
        b.box(tank, 12.5, 0.2, 3.2, 0, 0.15, 0);
        for (const s of [-1.55, 1.55]) {
          b.box(tank, 12.5, 2.5, 0.12, 0, 0.2, s);
          for (let x = -6; x <= 6; x += 1.5) b.box(tank, 0.14, 2.5, 0.1, x, 0.2, s * 1.05);
        }
        for (const x of [-6.2, -2, 2.2, 6.2]) b.box(tank, 0.12, 2.5, 3.1, x, 0.2, 0);
        b.box(mud, 12.2, 0.05, 3, 0, 2.15, 0);
        b.box(GRATE(), 12.5, 0.08, 1, 0, 2.7, 1.1);
        b.box(GRATE(), 1.2, 0.08, 3.1, -4, 2.7, 0);
        b.box(GRATE(), 1.2, 0.08, 3.1, 4.2, 2.7, 0);
        b.rail([[-6.2, 2.75, 1.6], [6.2, 2.75, 1.6]]);
        if (i > 0)
          for (const x of [-4, 0.2, 4.2]) {
            b.box(BLUE(), 0.7, 0.4, 0.7, x, 2.75, -0.4);
            b.cyl(mat("#4a5a66"), 0.24, 0.7, x, 3.15, -0.4, 0.24, 12);
          }
        else {
          for (const x of [-4.2, -0.9, 2.4]) shaker(b, x, 2.75, -0.4);
          b.vessel(mat("#c9c3b2"), 0.5, 1.8, 5, 3.6, -0.4, "z", false);
          b.person(0.8, 2.78, 1.1, Math.PI, ORANGE(), YELLOW(), "work");
        }
        b.hcyl(STEEL(), 0.14, 12, 0, 0.5, -1.9, "x", 10);
        b.stairs([8.6, 0, 1.1], [6.4, 2.6, 1.1], 0.9);
      }),
      0.4 + i * 0.04,
      41,
      0.3,
      z,
    ),
  );
  const pumps = add(make((b) => {
    mudPump(b, 0, 0, 0);
    mudPump(b, 0, 0, -4);
    b.pipe(STEEL(), [[-3.6, 2, 1.3], [-5.2, 2, 1.3], [-5.2, 0.4, 1.3], [-5.2, 0.4, 13], [-12, 0.4, 13]], 0.13);
    b.pipe(STEEL(), [[-3.6, 2, -2.7], [-5.2, 2, -2.7], [-5.2, 0.4, 1.3]], 0.13);
    b.person(-5.8, 0, -1, 1.2);
  }), 0.56, 40, 0.3, -20);
  const choke = add(make((b) => chokeManifold(b, 0, 0, 0)), 0.6, 28, 0.3, -11.5);
  const mgs = add(make((b) => gasBuster(b, 0, 0, 0)), 0.62, 32.2, 0.3, -14.6);
  const acc = add(make((b) => accumulator(b, 0, 0, 0)), 0.64, -26, 0.3, -8);
  const power = add(make((b) => {
    for (let i = 0; i < 4; i++) genset(b, 0, 0, -i * 3.6);
    b.at(0.5, 0, 5, 0, () => b.cabin(mat("#d8d9d2", { metal: 0.3 }), 9, 3, 3, 0, 0, 0, { ac: true }));
    // Cable trays toward the rig.
    for (let k = 0; k < 3; k++) b.hcyl(RUBBER(), 0.06, 9, 8.6, 0.12, 3 + k * 0.2, "x", 6);
  }), 0.66, -36, 0.3, -9);
  const fuel = add(make((b) => {
    b.vessel(WHITE(), 1.4, 9, 0, 1.9, 0, "x");
    b.vessel(WHITE(), 1.4, 9, 0, 1.9, -3.8, "x");
    b.box(mat("#6a675f", { metal: 0, rough: 1 }), 13, 0.7, 0.35, 0, 0, 2.4);
    b.box(mat("#6a675f", { metal: 0, rough: 1 }), 13, 0.7, 0.35, 0, 0, -6.4);
    b.pipe(STEEL(), [[5, 1, 0], [6, 1, 0], [6, 0.2, 0], [6, 0.2, 6]], 0.07);
  }), 0.74, -36, 0.3, -28);
  const water = add(make((b) => {
    for (let i = 0; i < 2; i++) {
      b.box(mat("#31586e", { metal: 0.4 }), 11, 3, 2.8, 0, 0.15, -i * 3.4);
      for (let x = -5; x <= 5; x += 1.25) b.box(mat("#31586e", { metal: 0.4 }), 0.12, 3, 2.92, x, 0.15, -i * 3.4);
    }
    b.ladder(5.8, 0.2, 0, 3, 1);
  }), 0.76, 41, 0.3, -31);
  // Sack barite and chemicals, mud-logging unit, camp.
  const logging = add(make((b) => {
    b.cabin(mat("#2f7a52", { metal: 0.25 }), 8, 2.8, 2.6, 0, 0, 0, { windows: lights.glass, ac: true });
    b.cyl(WHITE(), 0.04, 5, 3.6, 2.8, -0.8, 0.04, 6);
    for (let i = 0; i < 4; i++) {
      b.box(mat("#8c7a5a", { metal: 0, rough: 0.9 }), 1.2, 0.15, 1.2, -9 + i * 1.6, 0, 0.6);
      b.box(mat(i % 2 ? "#d9d4c4" : "#b7ab90", { metal: 0, rough: 0.95 }), 1.15, 1, 1.15, -9 + i * 1.6, 0.15, 0.6);
    }
    b.person(-4.8, 0, 2, 0.4, mat("#25476f", { metal: 0, rough: 0.8 }), WHITE());
  }), 0.8, 44, 0.3, -41);
  const camp = add(make((b) => {
    for (let i = 0; i < 6; i++) b.cabin(WHITE(), 11, 2.9, 3, -14 + (i % 3) * 13, 0, -Math.floor(i / 3) * 6.5, { windows: lights.glass, ac: true });
    // Pick-ups parked in front of the offices.
    for (let i = 0; i < 4; i++) {
      const m = mat(["#e7e7e2", "#b23a2a", "#e7e7e2", "#39424b"][i], { metal: 0.5, rough: 0.28 });
      const x = -16 + i * 5;
      b.box(m, 1.9, 0.75, 5, x, 0.5, 6.5);
      b.box(mat("#1c2a33", { metal: 0.6, rough: 0.12 }), 1.7, 0.65, 2, x, 1.25, 6.9);
      b.box(m, 1.75, 0.08, 1.8, x, 1.9, 6.9);
      for (const sx of [-0.85, 0.85]) for (const sz of [-1.6, 1.6]) b.hcyl(RUBBER(), 0.4, 0.26, x + sx, 0.4, 6.5 + sz, "x", 14);
    }
  }), 0.84, -22, 0.3, -72);
  add(make((b) => {
    // Location fence and windsock.
    const post = mat("#8c9094", { metal: 0.6 });
    const run: [number, number][] = [[-62, 4], [-62, -94], [62, -94], [62, 4]];
    for (let i = 1; i < run.length; i++) {
      const [ax, az] = run[i - 1];
      const [cx, cz] = run[i];
      const n = Math.round(Math.hypot(cx - ax, cz - az) / 4);
      for (let k = 0; k <= n; k++) b.rod(post, [ax + ((cx - ax) * k) / n, 0, az + ((cz - az) * k) / n], [ax + ((cx - ax) * k) / n, 1.8, az + ((cz - az) * k) / n], 0.05, 5);
      for (const y of [0.4, 1.1, 1.8]) b.rod(post, [ax, y, az], [cx, y, cz], 0.025, 4);
    }
    // Muster point and the PPE sign at the way in, an emergency shower and eyewash by the pits.
    signBoard(b, ["MUSTER POINT", "ASSEMBLY AREA"], "#1f8a4c", 31, 2.6, 0, 1.6, 1.1);
    signBoard(b, ["PPE REQUIRED", "HARD HAT · BOOTS · GLASSES", "COVERALLS · GLOVES"], "#1d5fa8", 27.4, 3.3, 0, 1.5, 0.9);
    signBoard(b, ["NO SMOKING", "NO NAKED FLAMES"], "#c62828", 38.5, -1.6, 0, 1.1, 0.55);
    eyewash(b, 46.4, 0, -1.2);
    b.rod(WHITE(), [54, 0, -4], [54, 8, -4], 0.07);
    b.geo(mat("#e8541a", { metal: 0, rough: 0.8 }), new THREE.CylinderGeometry(0.2, 0.5, 2.6, 12).rotateZ(Math.PI / 2 - 0.25), 55.4, 7.6, -4);
  }), 0.88);
  for (const [x, z] of [
    [-58, -4],
    [58, -4],
    [-54, -66],
    [54, -66],
  ]) {
    const g = make((b) => {
      b.box(DARK(), 2.2, 0.9, 1.4, 0, 0, 0);
      b.cyl(STEEL(), 0.12, 10, 0, 0.9, 0, 0.08, 8);
      b.box(DARK(), 2, 0.15, 0.2, 0, 10.6, 0);
      for (const k of [-0.75, -0.25, 0.25, 0.75]) b.box(lights.lamps, 0.36, 0.3, 0.14, k, 10.35, 0.12);
    });
    lights.lamp(0, 10.6, 0.4, true, g);
    add(g, 0.9, x, 0.3, z);
    tag(g, "lights", null, 0, 6, 0, { r: 3 });
  }

  /* ----- service equipment: solids control, mixing, logging, cementing, casing, fishing ----- */
  const cyclones = add(make((b) => hydrocyclones(b, 0, 0, 0)), 0.45, 53, 0.3, -7.3);
  const fuge = add(make((b) => centrifuge(b, 0, 0, 0)), 0.47, 53, 0.3, -12.8);
  const bins = add(make((b) => {
    cuttingsBin(b, 0, 0, 0);
    cuttingsBin(b, 3, 0, 0);
    // Discharge chute from the shakers.
    b.beam(STEEL(), [-0.6, 2.5, -1.2], [0.2, 1.3, -0.4], 0.5);
  }), 0.48, 38.6, 0.3, -1.6);
  const mixing = add(make((b) => {
    hopper(b, 0, 0, 0);
    pallets(b, 3.6, 0, 1.4, 4);
    b.pipe(STEEL(), [[-1, 3.7, 0], [-1, 4.4, -2.4], [7, 4.4, -2.4], [7, 7.6, -2.4]], 0.1);
  }), 0.5, 50, 0.3, -17.6);
  const bulk = add(make((b) => {
    bulkTank(b, 0, 0, 0, 6, 1.3);
    bulkTank(b, 0, 0, -3.6, 6, 1.3);
    b.box(DARK(), 0.4, 0.2, 5, -1.7, 0, -1.8);
  }), 0.52, 57, 0.3, -20.6);
  const trip = add(make((b) => tripTank(b, 0, 0, 0)), 0.54, 31, 0.3, -1.8);
  const trap = add(make((b) => {
    gasTrap(b, 0.75, 4.65, 15);
    b.pipe(mat("#d0d3c8", { metal: 0.2 }), [[0.75, 5, 15], [-0.7, 3.6, 15.8], [-0.7, 0.35, 15.8], [-0.7, 0.35, -19.2], [5.3, 0.35, -19.2], [5.3, 1.4, -19.6]], 0.04, 5);
  }), 0.81, 34.3, 0, -20);
  const cementing = add(make((b) => {
    cementUnit(b, 0, 0, 0);
    for (const z of [3.6, -0.4, -4.4]) bulkTank(b, -15, 0, z, 7, 1.4, mat("#c9c6bb", { metal: 0.35, rough: 0.5 }));
    batchMixer(b, -6.5, 0, -5.6);
    b.person(-3.2, 0, 2.2, 0.8, mat("#b23a2a", { metal: 0, rough: 0.8 }), WHITE());
  }), 0.86, -30, 0.3, -46);
  const tong = add(make((b) => casingTong(b, 0, 0, 0)), 0.32, -11, 0.3, -12.5, pkg);
  const crates = add(make((b) => floatCrates(b, 0, 0, 0)), 0.33, -15, 0.3, -30, pkg);
  const fishing = add(make((b) => fishingRack(b, 0, 0, 0)), 0.34, 10.5, 0.3, -32, pkg);

  // Pick anchors and clickable labels.
  tag(tanks[0], "shaker", "Shale shakers", -0.9, 3.6, -0.4, { r: 3.6, range: MID * 0.55, ly: 1.4 });
  tag(tanks[0], "degasser", "Degasser", 5, 3.6, -0.4, { r: 1.6, ly: 1.2 });
  tag(tanks[0], "mudtanks", null, 0, 1.4, 0, { r: 6.5 });
  tag(tanks[1], "mudtanks", "Active mud tanks", 0, 1.4, 0, { r: 6.5, range: MID * 0.55, ly: 2.8 });
  tag(tanks[2], "agitator", "Agitators", 0.2, 3.1, -0.4, { r: 4.5, ly: 0.9 });
  tag(pumps, "mudpump", "Mud pumps", 0, 1.6, -2, { r: 5, range: MID * 0.55, ly: 2.4 });
  tag(choke, "choke", "Choke manifold", 0, 1.2, 0, { r: 3, range: NEAR * 1.3, ly: 1.2 });
  tag(mgs, "mgs", "Mud-gas separator", 0, 4, 0, { r: 3, range: NEAR * 1.3, ly: 6.6 });
  tag(acc, "accumulator", "Accumulator", 0, 1, 0, { r: 2.8, range: NEAR * 1.3, ly: 1.4 });
  tag(power, "gensets", "Generators", 0, 1.8, -5.4, { r: 7.5, range: MID * 0.6, ly: 2.6 });
  tag(power, "vfd", "VFD house", 0.5, 1.5, 5, { r: 4.6, range: NEAR * 1.3, ly: 2.4 });
  tag(fuel, "fuel", "Fuel tanks", 0, 1.9, -1.9, { r: 5.5, range: NEAR * 1.5, ly: 2.2 });
  tag(water, "watertanks", "Water tanks", 0, 1.6, -1.7, { r: 5.5, range: NEAR * 1.5, ly: 2.4 });
  tag(logging, "mudlog", "Mud-logging unit", 0, 1.4, 0, { r: 4.5, range: MID * 0.6, ly: 3.4, tone: "default" });
  tag(logging, "chemicals", null, -6.6, 0.7, 0.6, { r: 3.4 });
  tag(camp, "camp", "Camp & offices", -1, 1.5, -3.2, { r: 15, range: MID, ly: 3 });
  tag(cyclones, "desander", "Desander & desilter", -0.6, 3.4, 0, { r: 2.6, ly: 1.6 });
  tag(cyclones, "mudcleaner", null, 0, 1.7, 0, { r: 1.6 });
  tag(fuge, "centrifuge", "Centrifuge", -0.3, 2.6, 0, { r: 2.4, ly: 1.2 });
  tag(bins, "cuttings", "Cuttings bins", 1.5, 0.8, 0, { r: 3, ly: 1.4 });
  tag(mixing, "hopper", "Mixing hopper", -1, 1.6, 0, { r: 2.4, ly: 2.2 });
  tag(mixing, "chemicals", "Sacked chemicals", 4.3, 0.8, 0.6, { r: 2.2, range: NEAR * 0.6, ly: 0.8 });
  tag(bulk, "barite", "Bulk barite tanks", 0, 4.5, -1.8, { r: 3.6, ly: 4.4 });
  tag(trip, "triptank", "Trip tank", -0.3, 2.4, 0, { r: 1.8, ly: 3 });
  tag(trap, "gastrap", "Gas trap", 0.75, 5, 15, { r: 1.1, range: NEAR * 0.5, ly: 0.7 });
  tag(trap, "sample", null, -0.7, 0.4, 0, { r: 1.2 });
  tag(cementing, "cementunit", "Cementing unit", 0, 1.6, 0, { r: 5, range: MID * 0.5, ly: 2.4 });
  tag(cementing, "silos", "Cement silos", -15, 4.5, -0.4, { r: 4.5, range: MID * 0.5, ly: 5 });
  tag(cementing, "batchmixer", "Batch mixer", -6.5, 1.2, -5.6, { r: 2.8, ly: 1.4 });
  tag(tong, "casingtong", "Casing tong & HPU", 1, 1, 0, { r: 2.8, ly: 1.4 });
  tag(crates, "centralizer", "Centralizers & floats", 2.3, 0.8, -0.8, { r: 3.4, ly: 1.4 });
  tag(crates, "float", null, 5.5, 0.5, -1.6, { r: 1 });
  tag(fishing, "fishing", "Fishing tools", 0, 1.2, -1.6, { r: 4.6, range: NEAR, ly: 1.4, tone: "default" });
  for (const t of FISH_TOOLS) tag(fishing, t.id, t.name, t.x, 1, 0.4, { r: 0.6, range: 34, ly: 0.7 });

  // Flow line to the shakers and high-pressure mud line to the standpipe: they stretch as the rig walks.
  const flowline = new Link(0.22, STEEL());
  const mudline = new Link(0.1, STEEL());
  const chokeline = new Link(0.09, STEEL());
  const umbilical = new Hose(0.16, RUBBER());
  root.add(flowline.mesh, mudline.mesh, chokeline.mesh, umbilical.mesh);

  // Burn pit for the well test.
  const pitG = new THREE.Group();
  const berm = new THREE.Mesh(new THREE.TorusGeometry(6, 1.1, 8, 24), mat("#7a6a52", { metal: 0, rough: 1 }));
  berm.rotation.x = Math.PI / 2;
  pitG.add(berm);
  pitG.add(Hc(0.16, 20, STEEL(), -10, 0.6, 4, "x"));
  const flame = new Flame(320, 1.5);
  flame.lean.set(0.5, 0, 0.15);
  pitG.add(flame.object);
  add(pitG, 0.92, 48, 0.3, -62);
  tag(pitG, "flarepit", null, 0, 1, 0, { r: 7 });
  for (const x of SLOTS) tag(root, "cellar", null, x, -1.2, 0, { r: 3 });

  const trucks = [makeTruck("flat"), makeTruck("box", C.yellow), makeTruck("flat", C.blue)];
  for (const t of trucks) {
    t.rotation.y = Math.PI / 2;
    world.add(t);
  }

  const lRig = label("2,000 hp walking rig", "accent", "landrig");
  const lBop = label("BOP stack", "default", "bop");
  const lMud = label("Mud system & solids control", "default", "mudtanks");
  lMud.position.set(44, 9, -10);
  lMud.userData.range = FAR;
  lMud.userData.inner = MID * 0.5;
  const lPit = label("Burn pit", "default", "flarepit");
  lPit.position.set(48, 4, -62);
  const lCellar = label("Four-slot cellar", "default", "cellar");
  lCellar.position.set(SLOTS[3] + 4, 1.5, 3);
  for (const l of [lRig, lBop, lMud, lPit, lCellar]) {
    root.add(l);
    labels.push(l);
  }

  let x0 = 0;
  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(x0, FLOOR + 6, 0),
    update(a) {
      const padP = a.p("pad");
      pad.visible = padP > 0;
      pad.scale.y = Math.max(0.01, smooth(padP));
      conductors.visible = a.p("conductor") > 0;
      conductors.position.y = 4 * (1 - smooth(a.p("conductor")));
      const move = a.p("movein");
      const down = a.p("rigdown");
      const out = (at: number) => 1 - smooth(seg(down, 0.35 + at * 0.55, 0.42 + at * 0.55));
      for (const { obj, at } of parts) {
        const k = Math.min(easeOutBack(seg(move, at, at + 0.1)), out(at));
        obj.visible = k > 0.001;
        obj.scale.setScalar(Math.max(0.001, k));
      }
      // Walking: the feet lift the rig a little with every step.
      const moving = Math.abs(a.slotX - x0) > 1e-4;
      x0 = a.slotX;
      pkg.position.set(x0, moving ? Math.abs(Math.sin(a.t * 4)) * 0.25 : 0, 0);
      const raised = smooth(a.p("mast")) * (1 - smooth(seg(down, 0, 0.3)));
      pivot.rotation.x = (-Math.PI / 2 + 0.07) * (1 - raised);
      // The escape line is rigged once the mast is up.
      escape.visible &&= raised > 0.995;
      const bopP = a.p("bop");
      bop.visible = bopP > 0 && !a.done("tree");
      bop.position.y = 0.1 + 9 * (1 - smooth(bopP));
      lBop.visible = bop.visible;
      lBop.position.set(x0 + 3.5, 6, 3);
      lRig.position.set(x0, FLOOR + 51, -2);

      const up = move >= 1 && down < 0.4;
      drill.update(floorInput(a, a.stringIn && raised > 0.98));
      lRig.visible = lMud.visible = lPit.visible = up;
      lCellar.visible = padP >= 1 && move < 0.05;

      const linked = up && bop.visible;
      flowline.mesh.visible = chokeline.mesh.visible = linked;
      mudline.mesh.visible = umbilical.mesh.visible = up;
      if (up) {
        flowline.set(new THREE.Vector3(x0 + 0.5, 9.2, 0), new THREE.Vector3(35.4, 4.3, -5.4));
        chokeline.set(new THREE.Vector3(x0 + 3.4, 0.8, -1.5), new THREE.Vector3(25.8, 1.5, -11.5));
        mudline.set(new THREE.Vector3(x0 + 7.4, 0.8, -6.6), new THREE.Vector3(28, 0.75, -7));
        umbilical.set(new THREE.Vector3(-26, 0.6, -5), new THREE.Vector3(x0 - 7.4, 7.6, -5.6), 0, 6, new THREE.Vector3(0, 0, -1));
      }

      flame.intensity = a.testFlare;
      flame.update(a.dt);
      lights.update(a.night, a.alarm, a.t);

      const hauling = (move > 0 && move < 1) || (down > 0.4 && down < 1);
      trucks.forEach((t, i) => {
        t.visible = hauling;
        if (!hauling) return;
        const p = move < 1 ? move : 1 - seg(down, 0.4, 1);
        const u = (p * 2.2 + i * 0.3) % 1;
        t.position.set(-1100 + u * 1030, 0.05, -70 + (i - 1) * 3);
      });
      return FLOOR;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Offshore shared pieces                                              */
/* ------------------------------------------------------------------ */

function makeTug() {
  const b = new Build();
  b.geo(mat("#a3341f", { metal: 0.3, rough: 0.45 }), hullGeo(30, 10, 4.5, 0.3), 0, -2, 0);
  b.geo(RUBBER(), hullGeo(30.6, 10.6, 0.6, 0.3), 0, 1.9, 0);
  b.box(WHITE(), 9, 3, 7, 3, 2.5, 0);
  b.box(WHITE(), 6, 2.4, 5.6, 3.6, 5.5, 0);
  b.box(mat("#1c2a33", { metal: 0.6, rough: 0.12 }), 6.1, 1, 5.7, 3.6, 6.4, 0);
  for (const s of [-1.6, 1.6]) b.cyl(YELLOW(), 0.6, 3.4, -1, 5.5, s, 0.6, 14);
  b.cyl(DARK(), 0.1, 5, 4, 7.9, 0, 0.06, 8);
  b.hcyl(DARK(), 0.8, 3, -8, 3.4, 0, "z", 16);
  b.rail([[-14, 2.5, -4.6], [-1, 2.5, -4.6]], 1, WHITE());
  b.rail([[-14, 2.5, 4.6], [-1, 2.5, 4.6]], 1, WHITE());
  return b.done();
}

/** Multi-storey living quarters with a helideck on top. */
function quarters(w: number, floors: number, d: number, deckR: number, lights: RigLights) {
  const g = new THREE.Group();
  const h = floors * 3;
  const long = windowWall(Math.round(w / 2), floors);
  const short = windowWall(Math.round(d / 2), floors);
  lights.walls.push(long, short);
  const roof = mat("#c9cbc6", { metal: 0.2, rough: 0.7 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [short, short, roof, roof, long, long]);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = true;
  g.add(box);
  const b = new Build();
  for (let k = 0; k <= floors; k++) b.box(k === floors ? DARK() : GRATE(), w + 1.6, 0.14, d + 1.6, 0, k * 3 - 0.1, 0);
  for (let k = 1; k <= floors; k++) b.rail([[-w / 2 - 0.75, k * 3, d / 2 + 0.75], [w / 2 + 0.75, k * 3, d / 2 + 0.75], [w / 2 + 0.75, k * 3, -d / 2 - 0.75]], 1, WHITE());
  b.cyl(WHITE(), 0.16, 7, -w / 2 + 1.5, h, -d / 2 + 1.5, 0.08, 8);
  b.ball(WHITE(), 1.1, -w / 2 + 3.6, h + 1.2, -d / 2 + 2, 1, 16);
  b.ball(WHITE(), 0.7, -w / 2 + 6, h + 0.8, -d / 2 + 2, 1, 14);
  for (let k = 0; k < 3; k++) b.box(mat("#c8c8c2"), 1.8, 1.1, 1.4, w / 2 - 2 - k * 2.4, h, -d / 2 + 1.6);
  g.add(b.done());
  const deck = helideck(deckR, lights.lamps);
  deck.position.set(0, h + 5.4, d * 0.1);
  g.add(deck);
  return g;
}

/* ------------------------------------------------------------------ */
/* Jack-up                                                             */
/* ------------------------------------------------------------------ */

export function makeJackup(): Rig {
  const root = new THREE.Group();
  const world = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const lights = new RigLights();
  const hullG = new THREE.Group();
  root.add(hullG);

  const s = new THREE.Shape();
  s.moveTo(-36, 14);
  s.lineTo(36, 14);
  s.lineTo(36, 34);
  s.lineTo(13, 78);
  s.lineTo(-13, 78);
  s.lineTo(-36, 34);
  s.lineTo(-36, 14);
  const hg = new THREE.ExtrudeGeometry(s, { depth: 7.5, bevelEnabled: false });
  hg.rotateX(-Math.PI / 2);
  const H = 7.5;
  const b = new Build();
  b.geo(mat("#24507a", { metal: 0.45, rough: 0.5 }), hg);
  const dg = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
  dg.rotateX(-Math.PI / 2);
  b.geo(mat("#5d6a61", { metal: 0.3, rough: 0.8 }), dg, 0, H, 0);
  const edge: [number, number, number][] = [
    [-35.7, H + 0.1, -14.3],
    [-35.7, H + 0.1, -33.9],
    [-12.8, H + 0.1, -77.7],
    [12.8, H + 0.1, -77.7],
    [35.7, H + 0.1, -33.9],
    [35.7, H + 0.1, -14.3],
  ];
  b.rail(edge, 1.1, WHITE());
  for (let k = 0; k < 5; k++) b.box(mat("#1d3f60", { metal: 0.45 }), 0.2, 7, 0.5, -30 + k * 15, 0.2, -13.8);
  // Jacking houses around each leg.
  const legPos: [number, number][] = [
    [-26, -23],
    [26, -23],
    [0, -68],
  ];
  for (const [x, z] of legPos)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const px = x + Math.cos(a) * 4.8;
      const pz = z + Math.sin(a) * 4.8;
      b.box(WHITE(), 2.2, 7.5, 2.2, px, H, pz, -a);
      b.box(YELLOW(), 2.4, 0.3, 2.4, px, H + 7.5, pz, -a);
      for (let j = 0; j < 4; j++) b.hcyl(DARK(), 0.35, 2.6, px, H + 1.2 + j * 1.6, pz, "x", 12);
    }
  // Engine room, mud pits, pumps, pipe deck and containers.
  b.cabin(mat("#d9dad4"), 20, 5.5, 11, -8, H, -52, { windows: lights.glass });
  for (const k of [-5, -2, 1]) b.cyl(DARK(), 0.45, 6, -8 + k, H + 5.5, -52, 0.45, 14);
  b.cabin(mat("#3f6f8d"), 13, 4, 9, 12, H, -47, {});
  mudPump(b, 14, H + 4, -46);
  for (let i = 0; i < 5; i++) b.cabin(mat([C.rigRed, C.blue, C.yellow, "#3c7a55", C.rigRed][i], { metal: 0.3 }), 6, 2.6, 2.4, 25, H, -33 - i * 2.7, {});
  pipesOnRack(b, mat("#6f665c", { metal: 0.65, rough: 0.45 }), -23, H + 0.4, -38, 26, 4, 0.11, 10);
  lifeboat(b, 22, H, -62, 1);
  lifeboat(b, -24, H, -56, -1);
  b.person(-14, H + 0.1, -18, 0.7);
  b.person(-12.5, H + 0.1, -17, -2);
  b.person(20, H + 0.1, -28, 1.8, mat("#25476f", { metal: 0, rough: 0.8 }), WHITE());
  hullG.add(b.done());
  const lq = quarters(24, 4, 13, 11, lights);
  lq.position.set(0, H, -82);
  hullG.add(lq);
  const cr = [crane(34, 0.55), crane(30, 0.75)];
  cr[0].group.position.set(-33, H, -30);
  cr[1].group.position.set(33, H, -30);
  hullG.add(cr[0].group, cr[1].group);

  const legs = legPos.map(([x, z]) => {
    const g = new THREE.Group();
    g.add(triLeg(7, 172, 34, mat(C.yellow, { metal: 0.45, rough: 0.5 }), 0.42));
    const can = new THREE.Mesh(new THREE.ConeGeometry(6, 4, 12), mat("#7d6d2a", { metal: 0.4 }));
    can.rotation.x = Math.PI;
    can.position.y = 1.8;
    g.add(can);
    g.position.set(x, 0, z);
    root.add(g);
    for (let y = 20; y < 172; y += 28) tag(g, "legs", y === 132 && x < 0 ? "Leg & spud can" : null, 0, y, 0, { r: 14, range: MID * 0.7 });
    tag(g, "legs", null, 0, 0, 0, { r: 8 });
    return g;
  });

  // Cantilever with the drilling package. It slides out, then sideways from slot to slot.
  const cant = new THREE.Group();
  hullG.add(cant);
  const floorLocal = H + 11;
  const cb = new Build();
  const red = mat("#b4362a", { metal: 0.4, rough: 0.5 });
  for (const x of [-8.5, 8.5]) {
    cb.box(red, 1.1, 4.8, 42, x, H + 0.2, -15);
    for (let z = -34; z < 5; z += 3) cb.box(red, 1.5, 4.8, 0.2, x, H + 0.2, z);
  }
  for (let z = -34; z < 6; z += 4) cb.box(red, 17, 0.6, 0.6, 0, H + 3.8, z);
  cb.box(GRATE(), 17, 0.12, 26, 0, H + 5, -22);
  cb.rail([[-8.8, H + 5.1, -35], [-8.8, H + 5.1, -9]]);
  cb.rail([[8.8, H + 5.1, -9], [8.8, H + 5.1, -35]]);
  // Substructure and BOP deck below the floor.
  for (const x of [-7, 7]) for (const z of [-6.5, 6]) cb.box(WHITE(), 0.9, 6, 0.9, x, H + 4.9, z);
  for (const x of [-7, 7]) {
    cb.beam(WHITE(), [x, H + 5, -6.5], [x, H + 10.6, 6], 0.35);
    cb.beam(WHITE(), [x, H + 5, 6], [x, H + 10.6, -6.5], 0.35);
  }
  cb.box(GRATE(), 14.5, 0.14, 13, 0, H + 4.9, 0);
  cb.stairs([10.2, H + 5, -12], [8, floorLocal - 0.2, -5.4], 1);
  cb.cabin(WHITE(), 7, 3, 3, -4.6, H + 5.1, -14, { windows: lights.glass });
  for (const x of [-3.5, 0, 3.5]) shaker(cb, x, H + 5.1, -20);
  gasBuster(cb, 7, H + 5.1, -18);
  chokeManifold(cb, 4.5, H + 5.1, -12.4);
  pipesOnRack(cb, mat("#5f6e62", { metal: 0.55, rough: 0.5 }), 0, H + 5.3, -29, 24, 3, 0.2, 11);
  cant.add(cb.done());
  const drill = new DrillPackage(
    { kind: "derrick", height: 48, floorW: 15.5, floorD: 14, paint: mat("#e2e2dc", { metal: 0.4, rough: 0.42 }), accent: mat("#b4362a", { metal: 0.4 }) },
    lights,
  );
  drill.tower.position.y = drill.floor.position.y = floorLocal;
  cant.add(drill.tower, drill.floor);
  const bop = bopStack(0);
  bop.scale.setScalar(0.62);
  bop.position.y = H + 4.6;
  cant.add(bop);
  lights.lamp(-12, H + 6, -20, true, hullG);
  lights.lamp(12, H + 6, -50, true, hullG);
  const flame = new Flame(300, 1.4);
  flame.lean.set(0.6, 0, 0.1);
  const boomFlare = new THREE.Group();
  const fb = new Build();
  for (const [y, z] of [
    [0.6, 0],
    [-0.5, 0.6],
    [-0.5, -0.6],
  ])
    fb.rod(WHITE(), [0, y, z], [30, y * 0.4, z * 0.4], 0.12, 6);
  for (let k = 0; k < 12; k++) {
    const u = k / 12;
    const w = (k + 1) / 12;
    const f = 1 - u * 0.6;
    const f2 = 1 - w * 0.6;
    fb.rod(WHITE(), [u * 30, 0.6 * f, 0], [w * 30, -0.5 * f2, 0.6 * f2], 0.05, 4);
    fb.rod(WHITE(), [u * 30, 0.6 * f, 0], [w * 30, -0.5 * f2, -0.6 * f2], 0.05, 4);
    fb.rod(WHITE(), [u * 30, -0.5 * f, 0.6 * f], [w * 30, -0.5 * f2, -0.6 * f2], 0.05, 4);
  }
  fb.cyl(STEEL(), 0.4, 1.2, 30, -0.2, 0, 0.25, 12);
  boomFlare.add(fb.done());
  flame.object.position.set(30, 0.9, 0);
  boomFlare.add(flame.object);
  boomFlare.position.set(36, H + 2, -18);
  boomFlare.rotation.y = 0.3;
  hullG.add(boomFlare);

  // Conductor from seabed to the cantilever, in world space at the well.
  const conductorGeo = new THREE.CylinderGeometry(0.7, 0.7, 1, 20);
  conductorGeo.translate(0, -0.5, 0);
  const conductor = new THREE.Mesh(conductorGeo, mat(C.darkSteel, { metal: 0.8, rough: 0.4 }));
  conductor.castShadow = true;
  world.add(conductor);

  const tug = makeTug();
  const towLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 0.12), mat("#dddddd"));
  world.add(tug, towLine);

  const lRig = label("Jack-up rig", "accent", "jackup");
  lRig.position.set(0, 86, -40);
  tag(hullG, "hull", null, 0, H * 0.5, -45, { r: 16 });
  tag(hullG, "gensets", "Engine room", -8, H + 3, -52, { r: 9, range: MID * 0.6, ly: 4.5 });
  tag(hullG, "mudmodule", "Mud module", 12, H + 2, -47, { r: 7, range: MID * 0.6, ly: 5 });
  tag(hullG, "mudpump", null, 14, H + 5.5, -46, { r: 4 });
  tag(hullG, "piperack", "Pipe deck", -23, H + 1, -38, { r: 7, range: NEAR * 1.3, ly: 1.6 });
  tag(hullG, "chemicals", null, 25, H + 1.3, -38.4, { r: 6 });
  tag(hullG, "lifeboat", "Lifeboats", 22, H + 1.5, -62, { r: 4, range: NEAR * 1.2, ly: 2 });
  tag(hullG, "lifeboat", null, -24, H + 1.5, -56, { r: 4 });
  tag(lq, "quarters", "Living quarters", 0, 6, 0, { r: 12, range: MID * 0.6, ly: 1 });
  tag(lq, "helideck", "Helideck", 0, 17.4, 1.3, { r: 9, range: MID * 0.6, ly: 1 });
  cr.forEach((c, i) => tag(c.group, "cranes", i ? null : "Crane", 0, 5, 0, { r: 5, range: NEAR * 1.3, ly: 4 }));
  tag(cant, "cantilever", "Cantilever", 0, H + 3.8, -26, { r: 9, range: NEAR * 1.3, ly: 1.6 });
  tag(cant, "shaker", "Shale shakers", 0, H + 6.6, -20, { r: 4, range: NEAR * 0.8, ly: 1.2 });
  tag(cant, "mgs", "Mud-gas separator", 7, H + 8, -18, { r: 2.6, range: NEAR * 0.8, ly: 4.6 });
  tag(cant, "choke", "Choke manifold", 4.5, H + 6.3, -12.4, { r: 2.6, range: NEAR * 0.7, ly: 1.2 });
  tag(cant, "casing", "Casing", 0, H + 6, -29, { r: 5, range: NEAR * 0.7, ly: 1 });
  tag(cant, "mudlog", "Mud-logging unit", -4.6, H + 6.6, -14, { r: 3.4, range: NEAR * 0.8, ly: 2.2 });
  tag(bop, "bop", "BOP stack", 0, 4, 0, { r: 3, range: NEAR * 0.6, ly: 3 });
  tag(bop, "diverter", null, 0, 7.5, 0, { r: 1.5 });
  tag(boomFlare, "boomflare", "Burner boom", 20, 1, 0, { r: 11, range: MID * 0.6, ly: 2 });
  tag(conductor, "conductor", null, 0, -0.5, 0, { r: 3 });
  root.add(lRig);
  labels.push(lRig);
  const lCond = label('30" conductor', "default", "conductor");
  lCond.userData.r = 10;
  world.add(lCond);
  labels.push(lCond);

  let floorWorld = 0;
  let x0 = 0;
  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(x0, floorWorld + 6, -2),
    update(a) {
      const started = a.stage !== "survey" && a.stage !== "plan";
      const down = a.p("rigdown");
      root.visible = started && down < 1;
      const tow = a.p("tow");
      let x = THREE.MathUtils.lerp(-950, 0, smooth(tow));
      if (down > 0) x = THREE.MathUtils.lerp(0, 1000, smooth(seg(down, 0.55, 1)));
      root.position.x = x;

      const rise = smooth(a.p("hull")) * (1 - smooth(seg(down, 0.2, 0.42)));
      const hullBottom = THREE.MathUtils.lerp(-4.5, 24, rise);
      hullG.position.y = hullBottom + Math.sin(a.t * 0.8) * 0.25 * (1 - rise);
      const pinned = a.seabedY - 4;
      const transit = hullBottom - 4;
      const legDown = smooth(a.p("legs")) * (1 - smooth(seg(down, 0.42, 0.55)));
      const legBottom = THREE.MathUtils.lerp(transit, pinned, legDown);
      legs.forEach((l) => (l.position.y = legBottom));

      x0 = a.slotX;
      const outK = smooth(a.p("cantilever")) * (1 - smooth(seg(down, 0, 0.2)));
      cant.position.set(x0 * outK, 0, THREE.MathUtils.lerp(-16, 0, outK));
      floorWorld = hullBottom + floorLocal;
      drill.update(floorInput(a, a.stringIn && a.p("cantilever") >= 1));
      bop.visible = a.p("cantilever") >= 1 && !a.done("tree") && down < 0.05;
      cr[0].slew.rotation.y = Math.sin(a.t * 0.06) * 1.1 + 1.6;
      cr[1].slew.rotation.y = Math.sin(a.t * 0.05 + 2) * 0.9 - 1.8;

      const cond = a.p("cantilever");
      conductor.visible = cond > 0.5 && down < 0.2 && a.p("skid") === 0;
      const top = hullBottom + H + 4.6;
      conductor.position.set(x0, top, 0);
      conductor.scale.y = Math.max(0.01, (top - a.seabedY) * smooth(seg(cond, 0.5, 1)));
      lCond.visible = conductor.visible;
      lCond.position.set(x0 + 2, (floorWorld + a.seabedY) / 2, 2);

      const towing = (tow > 0 && tow < 1) || (down > 0.55 && down < 1);
      tug.visible = towLine.visible = towing || (started && tow === 0);
      tug.position.set(x + 140, 0, -40);
      towLine.position.set(x + 70, 2, -40);
      towLine.scale.x = 100;

      flame.intensity = a.testFlare;
      flame.update(a.dt);
      lights.update(a.night, a.alarm, a.t);
      return floorWorld;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Semi-submersible                                                    */
/* ------------------------------------------------------------------ */

export function makeSemisub(): Rig {
  const root = new THREE.Group();
  const world = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const lights = new RigLights();
  const hullMat = mat("#d0a51f", { metal: 0.4, rough: 0.45 });
  const pontMat = mat("#7f2a22", { metal: 0.35, rough: 0.6 });
  const deckTop = 46;
  const b = new Build();
  for (const sx of [-1, 1]) {
    // Pontoon with rounded ends, columns with fender strakes and draft marks, braces.
    b.box(pontMat, 13, 9, 92, sx * 32, 0, 0);
    for (const sz of [-1, 1]) b.cyl(pontMat, 6.5, 9, sx * 32, 0, sz * 46, 6.5, 28);
    for (const sz of [-1, 1]) {
      b.cyl(hullMat, 6.4, 27, sx * 32, 9, sz * 36, 6.4, 32);
      b.cyl(mat("#7f2a22", { metal: 0.35 }), 6.46, 9, sx * 32, 9, sz * 36, 6.46, 32);
      for (let k = 0; k < 9; k++) b.box(WHITE(), 0.5, 0.25, 0.06, sx * 32, 18.5 + k * 1.8, sz * 36 + 6.42);
      b.ladder(sx * 32 + sx * 3, 18, sz * 36 + 5.8, 18, 1);
      b.box(DARK(), 2.2, 2.4, 2.6, sx * 38.6, 12, sz * 36);
    }
    b.cyl(hullMat, 2.1, 26, sx * 32, 9, 0, 2.1, 20);
  }
  for (const z of [-36, 36]) b.hcyl(hullMat, 1.5, 52, 0, 13, z, "x", 18);
  for (const sx of [-1, 1]) for (const z of [-36, 36]) b.rod(hullMat, [sx * 27, 14, z], [0, 36, z], 1, 14);
  // Upper hull with stiffeners and a moonpool.
  const deckM = mat("#dedcd4", { metal: 0.25, rough: 0.5 });
  b.box(deckM, 88, 10, 38, 0, 36, 28);
  b.box(deckM, 88, 10, 38, 0, 36, -28);
  b.box(deckM, 34, 10, 18, -27, 36, 0);
  b.box(deckM, 34, 10, 18, 27, 36, 0);
  for (let x = -42; x <= 42; x += 6) for (const z of [47.1, -47.1]) b.box(deckM, 0.35, 9.4, 0.3, x, 36.3, z);
  b.box(mat("#c23a24", { metal: 0.3 }), 88.3, 1.4, 94.3, 0, 41, 0);
  b.box(mat("#5d6a61", { metal: 0.3, rough: 0.8 }), 88, 0.12, 38, 0, deckTop, 28);
  b.box(mat("#5d6a61", { metal: 0.3, rough: 0.8 }), 88, 0.12, 38, 0, deckTop, -28);
  b.rail([[-43.8, deckTop, 46.8], [43.8, deckTop, 46.8], [43.8, deckTop, -46.8], [-43.8, deckTop, -46.8], [-43.8, deckTop, 46.8]], 1.1, WHITE());
  // Riser and pipe decks, engine house, mud module, containers, lifeboats, thrusters' power packs.
  for (let i = 0; i < 7; i++) {
    b.hcyl(mat("#d9822b", { metal: 0.2, rough: 0.6 }), 0.62, 18, 22 + i * 1.5, deckTop + 1.1, 20, "z", 16);
    for (const z of [11, 29]) b.hcyl(STEEL(), 0.85, 0.35, 22 + i * 1.5, deckTop + 1.1, z, "z", 16);
  }
  pipesOnRack(b, mat("#6f665c", { metal: 0.65, rough: 0.45 }), 26, deckTop + 0.4, -22, 34, 5, 0.11, 13);
  pipesOnRack(b, mat("#5f6e62", { metal: 0.55, rough: 0.5 }), 36.5, deckTop + 0.4, -22, 14, 4, 0.2, 12);
  b.cabin(mat("#d9dad4"), 26, 6, 13, 20, deckTop, -39, { windows: lights.glass });
  for (const k of [-6, -2, 2, 6]) b.cyl(DARK(), 0.55, 7, 20 + k, deckTop + 6, -40, 0.55, 14);
  b.cabin(mat("#3f6f8d"), 18, 5, 11, -27, deckTop, -18, {});
  mudPump(b, -26, deckTop + 5, -17);
  for (const x of [-32, -28.4, -24.8]) shaker(b, x, deckTop + 5, -21);
  gasBuster(b, -17, deckTop, -24);
  chokeManifold(b, -24, deckTop, -8);
  accumulator(b, -30, deckTop, -8);
  for (let i = 0; i < 8; i++) b.cabin(mat([C.rigRed, C.blue, C.yellow, "#3c7a55"][i % 4], { metal: 0.3 }), 6, 2.6, 2.4, 14 + Math.floor(i / 4) * 7, deckTop, 35 + (i % 4) * 2.7, {});
  lifeboat(b, -34, deckTop, 45, 1);
  lifeboat(b, -22, deckTop, 45, 1);
  lifeboat(b, 30, deckTop, -45.5, -1);
  // Moonpool substructure under the floor.
  for (const x of [-7.5, 7.5]) for (const z of [-7, 7]) b.box(hullMat, 1, 8, 1, x, deckTop - 4, z);
  b.stairs([13.5, deckTop, 8], [8.4, deckTop + 3.8, 5.5], 1.2);
  b.person(12, deckTop + 0.1, 14, 2.4);
  b.person(13.4, deckTop + 0.1, 14.8, -1.4, mat("#25476f", { metal: 0, rough: 0.8 }), WHITE());
  b.person(-12, deckTop + 0.1, 10, 1);
  root.add(b.done());
  const lq = quarters(30, 5, 16, 12, lights);
  lq.position.set(-25, deckTop, 29);
  root.add(lq);
  const cr = [crane(38, 0.5), crane(38, 0.6)];
  cr[0].group.position.set(38, deckTop, 32);
  cr[1].group.position.set(-39, deckTop, -38);
  root.add(cr[0].group, cr[1].group);

  const floorLocal = deckTop + 4;
  const drill = new DrillPackage(
    { kind: "derrick", height: 56, floorW: 17.5, floorD: 15.5, paint: mat("#e2e2dc", { metal: 0.4, rough: 0.42 }), accent: mat("#c23a24", { metal: 0.4 }) },
    lights,
  );
  drill.tower.position.y = drill.floor.position.y = floorLocal;
  root.add(drill.tower, drill.floor);
  lights.lamp(30, deckTop + 4, 34, true, root);
  lights.lamp(-30, deckTop + 4, -30, true, root);
  const flame = new Flame(320, 1.5);
  const boomFlare = new THREE.Group();
  boomFlare.add(B(36, 0.35, 0.35, WHITE(), 18, 0.6, 0), B(36, 0.35, 0.35, WHITE(), 18, -0.6, 0.6), B(36, 0.35, 0.35, WHITE(), 18, -0.6, -0.6));
  for (let k = 0; k < 14; k++) boomFlare.add(B(0.2, 1.4, 1.4, WHITE(), 1 + k * 2.6, -0.6, 0));
  flame.object.position.set(36, 0.9, 0);
  boomFlare.add(flame.object);
  boomFlare.position.set(44, 43, 20);
  boomFlare.rotation.y = -0.4;
  root.add(boomFlare);

  // Riser with buoyancy modules, telescopic joint and subsea BOP (world space at the well).
  const riserGeo = new THREE.CylinderGeometry(0.75, 0.75, 1, 20);
  riserGeo.translate(0, -0.5, 0);
  const riser = new THREE.Mesh(riserGeo, mat("#d9822b", { metal: 0.2, rough: 0.6 }));
  world.add(riser);
  const kl = [-0.95, 0.95].map((x) => {
    const g = new THREE.CylinderGeometry(0.12, 0.12, 1, 8);
    g.translate(x, -0.5, 0);
    const m = new THREE.Mesh(g, STEEL());
    world.add(m);
    return m;
  });
  const couplings = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.05, 1.05, 0.5, 20), STEEL(), 16);
  couplings.frustumCulled = false;
  world.add(couplings);
  const bop = subseaBop();
  world.add(bop);
  const lBop = label("Subsea BOP", "default", "subseabop");
  lBop.userData.r = 7;
  lBop.position.set(6, 8, 4);
  bop.add(lBop);
  labels.push(lBop);
  const lRiser = label("Marine riser", "default", "riser");
  lRiser.userData.r = 30;
  world.add(lRiser);
  labels.push(lRiser);

  // Mooring spread.
  const anchors: THREE.Vector3[] = [];
  const lines: THREE.Line[] = [];
  const fair: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
    const col = [
      [32, 38],
      [32, -38],
      [-32, -38],
      [-32, 38],
    ][Math.floor(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4];
    fair.push(new THREE.Vector3(col[0] * 1.2, 12, col[1]));
    anchors.push(new THREE.Vector3(Math.cos(a) * 620, 0, Math.sin(a) * 620));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(33 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#d8d2c0" }));
    l.frustumCulled = false;
    lines.push(l);
    world.add(l);
    const anchor = Cy(0.5, 6, mat(C.darkSteel), anchors[i].x, 0, anchors[i].z);
    anchor.userData.anchor = true;
    world.add(anchor);
    tag(anchor, "moorings", null, 0, 3, 0, { r: 8 });
    tag(root, "moorings", i === 0 ? "Mooring lines" : null, fair[i].x, fair[i].y, fair[i].z, { r: 5, range: MID * 0.6, ly: 3 });
  }

  const tugs = [makeTug(), makeTug()];
  world.add(...tugs);

  const lRig = label("Semi-submersible", "accent", "semisub");
  lRig.position.set(0, floorLocal + 66, 0);
  for (const sx of [-1, 1]) {
    tag(root, "pontoons", sx > 0 ? "Pontoons & columns" : null, sx * 32, 4.5, 0, { r: 22, range: MID * 0.7, ly: 0 });
    for (const sz of [-1, 1]) tag(root, "pontoons", null, sx * 32, 22, sz * 36, { r: 10 });
  }
  tag(root, "riser", "Riser deck", 26.5, deckTop + 1.4, 20, { r: 9, range: NEAR * 1.3, ly: 1.4 });
  tag(root, "piperack", "Pipe deck", 30, deckTop + 1, -22, { r: 9, range: NEAR * 1.3, ly: 1.6 });
  tag(root, "gensets", "Engine house", 20, deckTop + 3, -39, { r: 11, range: MID * 0.6, ly: 4 });
  tag(root, "mudmodule", "Mud module", -27, deckTop + 2.5, -18, { r: 9, range: MID * 0.6, ly: 10 });
  tag(root, "shaker", "Shale shakers", -28.4, deckTop + 6.5, -21, { r: 4.5, range: NEAR, ly: 1.2 });
  tag(root, "mudpump", null, -26, deckTop + 6.5, -17, { r: 4 });
  tag(root, "mgs", "Mud-gas separator", -17, deckTop + 4, -24, { r: 3, range: NEAR, ly: 6.6 });
  tag(root, "choke", "Choke manifold", -24, deckTop + 1.2, -8, { r: 3, range: NEAR, ly: 1.2 });
  tag(root, "accumulator", "Accumulator", -30, deckTop + 1, -8, { r: 3, range: NEAR, ly: 1.4 });
  tag(root, "lifeboat", "Lifeboats", -28, deckTop + 1.5, 45, { r: 7, range: NEAR * 1.2, ly: 2 });
  tag(root, "lifeboat", null, 30, deckTop + 1.5, -45.5, { r: 4 });
  tag(root, "chemicals", null, 17.5, deckTop + 1.3, 39, { r: 7 });
  tag(lq, "quarters", "Living quarters", 0, 7, 0, { r: 15, range: MID * 0.6, ly: 1 });
  tag(lq, "helideck", "Helideck", 0, 20.4, 1.6, { r: 10, range: MID * 0.6, ly: 1 });
  cr.forEach((c, i) => tag(c.group, "cranes", i ? null : "Crane", 0, 5, 0, { r: 5, range: NEAR * 1.3, ly: 4 }));
  tag(boomFlare, "boomflare", "Burner boom", 18, 0, 0, { r: 12, range: MID * 0.6, ly: 2 });
  tag(bop, "subseabop", null, 0, 6, 0, { r: 6 });
  root.add(lRig);
  labels.push(lRig);

  let floorWorld = 0;
  let x0 = 0;
  const m4 = new THREE.Matrix4();
  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(x0, floorWorld + 6, 0),
    update(a) {
      const started = a.stage !== "survey" && a.stage !== "plan";
      const down = a.p("rigdown");
      root.visible = started && down < 1;
      const tow = a.p("tow");
      x0 = a.slotX;
      let x = THREE.MathUtils.lerp(-1200, x0, smooth(tow));
      if (down > 0) x = THREE.MathUtils.lerp(x0, 1300, smooth(seg(down, 0.6, 1)));
      const ballast = smooth(a.p("ballast")) * (1 - smooth(seg(down, 0.45, 0.6)));
      const y = THREE.MathUtils.lerp(-7, -25, ballast) + Math.sin(a.t * 0.6) * (0.5 - ballast * 0.35);
      root.position.set(x, y, 0);
      root.rotation.z = Math.sin(a.t * 0.45) * 0.006;
      floorWorld = y + floorLocal;

      for (const o of world.children) if (o.userData.anchor) o.position.y = a.seabedY + 2;
      const moor = a.p("moor") * (1 - smooth(seg(down, 0.2, 0.45)));
      lines.forEach((l, i) => {
        const pos = l.geometry.attributes.position as THREE.BufferAttribute;
        const f = fair[i].clone().add(root.position);
        const an = anchors[i].clone();
        an.y = a.seabedY;
        for (let k = 0; k <= 32; k++) {
          const u = k / 32;
          pos.setXYZ(k, f.x + (an.x - f.x) * u, THREE.MathUtils.lerp(f.y, an.y, Math.pow(u, 0.55)), f.z + (an.z - f.z) * u);
        }
        pos.needsUpdate = true;
        l.geometry.setDrawRange(0, Math.round(33 * moor));
        l.visible = moor > 0.01 && root.visible;
      });

      // While the rig moves between slots the stack hangs clear of the wellheads.
      const sk = a.p("skid");
      const lift = sk > 0 && sk < 1 ? smooth(seg(sk, 0, 0.18)) * (1 - smooth(seg(sk, 0.86, 1))) * 24 : 0;
      const rp = a.p("riser") * (1 - smooth(seg(down, 0, 0.2)));
      bop.visible = rp > 0 && root.visible && !(a.done("tree") && sk === 0);
      const bopTop = THREE.MathUtils.lerp(floorWorld - 10, a.seabedY + 14.5, smooth(rp)) + lift;
      bop.position.set(x0, bopTop - 14.5, 0);
      riser.visible = bop.visible;
      riser.position.set(x0, floorWorld, 0);
      riser.scale.y = Math.max(0.01, floorWorld - bopTop);
      for (const m of kl) {
        m.visible = riser.visible;
        m.position.copy(riser.position);
        m.scale.y = riser.scale.y;
      }
      couplings.visible = riser.visible;
      for (let k = 0; k < 16; k++) couplings.setMatrixAt(k, m4.makeTranslation(x0, floorWorld - ((k + 1) / 17) * riser.scale.y, 0));
      couplings.instanceMatrix.needsUpdate = true;
      lRiser.visible = riser.visible && rp >= 1;
      lRiser.position.set(x0 + 3, (floorWorld + a.seabedY) / 2, 2);

      drill.update(floorInput(a, a.stringIn && rp >= 1));
      cr[0].slew.rotation.y = Math.sin(a.t * 0.05) * 1.2 + 2.6;
      cr[1].slew.rotation.y = Math.sin(a.t * 0.04 + 1) * 1 + 0.3;

      const towing = (tow >= 0 && tow < 1 && started) || (down > 0.6 && down < 1);
      tugs.forEach((t, i) => {
        t.visible = towing;
        t.position.set(x + 170 + i * 30, 0, (i ? 1 : -1) * 30);
      });

      flame.intensity = a.testFlare;
      flame.update(a.dt);
      lights.update(a.night, a.alarm, a.t);
      return floorWorld;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Seismic acquisition                                                 */
/* ------------------------------------------------------------------ */

function makeVibroseis() {
  const b = new Build();
  const body = mat("#d9a41c", { metal: 0.35, rough: 0.45 });
  const glass = mat("#1c2a33", { metal: 0.6, rough: 0.12 });
  b.box(DARK(), 1.5, 0.5, 9.6, 0, 1.1, 0);
  b.box(body, 2.8, 1.5, 3, 0, 1.6, -3.2);
  for (let k = 0; k < 6; k++) b.box(DARK(), 2.84, 0.08, 0.3, 0, 1.9 + k * 0.18, -4.6);
  b.box(body, 2.6, 0.9, 2, 0, 1.3, 4.2);
  b.box(body, 2.5, 1.5, 1.8, 0, 2.2, 4.1);
  b.box(glass, 2.2, 0.9, 0.08, 0, 2.6, 5.02);
  b.box(glass, 2.56, 0.8, 1.1, 0, 2.65, 4.2);
  b.cyl(STEEL(), 0.12, 1.6, 1.1, 3, -2.4, 0.12, 8);
  // Vibrator: guide columns, reaction mass and base plate.
  for (const s of [-0.9, 0.9]) b.cyl(STEEL(), 0.14, 3, s, 0.4, 0.4, 0.14, 12);
  b.box(RED(), 1.5, 1.2, 1.6, 0, 1.2, 0.4);
  b.box(DARK(), 2.5, 0.25, 2.2, 0, 0.08, 0.4);
  for (const z of [3.6, -3.4])
    for (const sx of [-1, 1]) {
      b.hcyl(RUBBER(), 0.95, 0.85, sx * 1.65, 0.95, z, "x", 22);
      b.hcyl(body, 0.45, 0.06, sx * 2.1, 0.95, z, "x", 16);
      for (let k = 0; k < 14; k++) {
        const t = (k / 14) * Math.PI * 2;
        b.box(RUBBER(), 0.86, 0.14, 0.2, sx * 1.65, 0.88 + Math.sin(t) * 0.95, z + Math.cos(t) * 0.95);
      }
    }
  b.rail([[-1.35, 3.1, -4.6], [-1.35, 3.1, -1.8], [1.35, 3.1, -1.8], [1.35, 3.1, -4.6]], 0.8);
  return b.done();
}

function makeSurveyVessel() {
  const b = new Build();
  b.geo(mat("#c24a24", { metal: 0.3, rough: 0.45 }), hullGeo(84, 20, 9, 0.22), 0, -4, 0);
  b.geo(WHITE(), hullGeo(84.3, 20.3, 0.5, 0.22), 0, 4.2, 0);
  b.geo(mat("#5d6a61", { metal: 0.3, rough: 0.8 }), hullGeo(83, 19, 0.15, 0.22), 0, 5, 0);
  const glass = mat("#1c2a33", { metal: 0.6, rough: 0.12 });
  for (let k = 0; k < 3; k++) {
    const w = 26 - k * 4;
    b.box(WHITE(), w, 3, 16 - k, 18 - k, 5 + k * 3, 0);
    b.box(glass, w * 0.96, 0.8, 16.1 - k, 18 - k, 6.4 + k * 3, 0);
    b.rail([[18 - k - w / 2, 8 + k * 3, 8 - k / 2], [18 - k + w / 2, 8 + k * 3, 8 - k / 2]], 1, WHITE());
  }
  b.box(WHITE(), 9, 3, 15, 20, 14, 0);
  b.box(glass, 9.1, 1.3, 15.1, 20, 15.2, 0);
  b.cyl(WHITE(), 0.35, 9, 17, 17, 0, 0.15, 10);
  b.ball(WHITE(), 1.1, 21, 18.2, -4, 1, 16);
  b.cyl(mat("#c24a24"), 1.6, 5, 5, 11, 0, 1.4, 18);
  // Streamer reels and the gun deck at the stern.
  for (let k = 0; k < 4; k++) b.hcyl(mat("#e0b020", { metal: 0.2 }), 1.9, 2.6, -14 - k * 4.6, 7.2, k % 2 ? 4 : -4, "z", 20);
  b.box(STEEL(), 5, 7, 17, -37, 5, 0);
  b.box(DARK(), 4, 6, 14, -37.6, 5, 0);
  for (const z of [-7, 0, 7]) b.beam(YELLOW(), [-34, 12, z], [-43, 11, z], 0.4);
  return b.done();
}

export type Seismic = {
  group: THREE.Group;
  labels: THREE.Object3D[];
  /** Returns the current shot points (world), for spawning wavefronts. */
  update(p: number, t: number, dt: number, visible: boolean): THREE.Vector3[];
};

export function makeSeismic(offshore: boolean): Seismic {
  const group = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  if (!offshore) {
    const trucks = [0, 1, 2, 3].map(() => makeVibroseis());
    trucks.forEach((t) => {
      t.rotation.y = Math.PI / 2;
      group.add(t);
    });
    // Geophone lines.
    const n = 1400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const line = i % 14;
      pos[i * 3] = -300 + (Math.floor(i / 14) / (n / 14)) * 600;
      pos[i * 3 + 1] = 0.5;
      pos[i * 3 + 2] = -300 + line * 23;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const phones = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#7df9ff", size: 1.6, transparent: true, opacity: 0.9 }));
    group.add(phones);
    const l = label("Vibroseis trucks", "accent", "vibroseis");
    group.add(l);
    labels.push(l);
    const lg = label("Geophone lines", "default", "geophones");
    lg.position.set(-200, 4, -250);
    group.add(lg);
    labels.push(lg);
    return {
      group,
      labels,
      update(p, t, _dt, visible) {
        group.visible = visible;
        const x = -280 + p * 560;
        const shots: THREE.Vector3[] = [];
        trucks.forEach((tr, i) => {
          const z = -40 - i * 55;
          const shaking = p > 0 && p < 1;
          tr.position.set(x - i * 8, shaking ? Math.sin(t * 60 + i) * 0.06 : 0, z);
          shots.push(new THREE.Vector3(tr.position.x, 0, z));
        });
        l.position.set(x, 9, -60);
        (phones.material as THREE.PointsMaterial).opacity = 0.5 + Math.sin(t * 6) * 0.35;
        return shots;
      },
    };
  }

  const ship = makeSurveyVessel();
  group.add(ship);
  const streamers: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(520, 0.35, 0.35), mat("#ffb02e", { emissive: "#ff9a1a", ei: 0.6 }));
    group.add(s);
    streamers.push(s);
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), fresh("#ff5a2a", { emissive: "#ff3a0a", ei: 1.5 }));
    s.add(buoy);
    buoy.position.x = -260;
  }
  const bubbles = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7 }));
  group.add(bubbles);
  const l = label("Seismic vessel · air guns & streamers", "accent", "seisvessel");
  group.add(l);
  labels.push(l);
  return {
    group,
    labels,
    update(p, t, _dt, visible) {
      group.visible = visible;
      const x = -420 + p * 840;
      ship.position.set(x, Math.sin(t) * 0.3, -110);
      streamers.forEach((s, i) => {
        const z = -110 + (i - 2.5) * 22;
        s.position.set(x - 60 - 260, -1, z);
      });
      const phase = (t * 1.6) % 1;
      bubbles.visible = p > 0 && p < 1;
      bubbles.position.set(x - 50, 0.5, -110);
      bubbles.scale.setScalar(1 + phase * 9);
      (bubbles.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - phase);
      l.position.set(x, 26, -110);
      return p > 0 && p < 1 ? [new THREE.Vector3(x - 50, 0, -110)] : [];
    },
  };
}

/** Expanding wavefront shells from seismic shots. */
export class Wavefronts {
  readonly group = new THREE.Group();
  private pool: { mesh: THREE.Mesh; m: THREE.MeshBasicMaterial; age: number; life: number }[] = [];
  private cool = 0;
  constructor() {
    const geo = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.MeshBasicMaterial({ color: "#7df9ff", transparent: true, opacity: 0, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(geo, m);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({ mesh, m, age: 0, life: 2.6 });
    }
  }
  update(dt: number, shots: THREE.Vector3[], depthUnits: number) {
    this.cool -= dt;
    if (shots.length && this.cool <= 0) {
      this.cool = 0.55;
      for (const s of shots) {
        const w = this.pool.find((x) => !x.mesh.visible);
        if (!w) break;
        w.mesh.visible = true;
        w.age = 0;
        w.mesh.position.copy(s);
      }
    }
    for (const w of this.pool) {
      if (!w.mesh.visible) continue;
      w.age += dt;
      const k = w.age / w.life;
      if (k >= 1) {
        w.mesh.visible = false;
        continue;
      }
      const r = 4 + k * depthUnits;
      w.mesh.scale.set(r, r, r);
      w.m.opacity = 0.55 * (1 - k);
    }
  }
}
