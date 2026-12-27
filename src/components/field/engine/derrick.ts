import * as THREE from "three";
import { MID, NEAR, fresh, halo, mat, rng, smooth, tag } from "./kit";
import { BLUE, Build, CHROME, DARK, GRATE, Hose, ORANGE, RED, RUBBER, STEEL, WHITE, YELLOW } from "./parts";

/* Derrick or mast with its hoisting gear, top drive, racked pipe and the drill floor. */

export class RigLights {
  /** Lamp glass: shared so every fitting brightens together. */
  lamps = fresh("#fff6d8", { emissive: "#fff1c2", ei: 0.2 });
  beacon = fresh("#ff3030", { emissive: "#ff2020", ei: 0 });
  /** Lit window panes (cabins and accommodation). */
  glass = fresh("#31424d", { emissive: "#ffd48a", ei: 0, metal: 0.5, rough: 0.12 });
  walls: THREE.MeshStandardMaterial[] = [];
  private lights: THREE.PointLight[] = [];
  private halos: THREE.Sprite[] = [];
  private beaconHalos: THREE.Sprite[] = [];

  lamp(x: number, y: number, z: number, withLight: boolean, parent: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), this.lamps);
    m.position.set(x, y, z);
    parent.add(m);
    const h = halo("#ffe2a8", withLight ? 9 : 4);
    h.position.set(x, y, z);
    parent.add(h);
    this.halos.push(h);
    if (withLight) {
      const l = new THREE.PointLight("#ffe7b0", 0, 110, 1);
      l.position.set(x, y, z);
      parent.add(l);
      this.lights.push(l);
    }
  }
  beaconAt(x: number, y: number, z: number, parent: THREE.Object3D) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), this.beacon);
    b.position.set(x, y, z);
    parent.add(b);
    const h = halo("#ff2a2a", 9);
    h.position.set(x, y, z);
    parent.add(h);
    this.beaconHalos.push(h);
  }
  update(night: number, alarm: boolean, t: number) {
    this.lamps.emissiveIntensity = 0.3 + night * 2.4;
    this.glass.emissiveIntensity = 0.05 + night * 1.0;
    for (const w of this.walls) w.emissiveIntensity = night * 0.9;
    for (const l of this.lights) l.intensity = night * 42;
    for (const h of this.halos) h.material.opacity = night * 0.42;
    const on = alarm && Math.sin(t * 12) > 0;
    this.beacon.emissiveIntensity = alarm ? (on ? 8 : 0.4) : 0;
    for (const h of this.beaconHalos) h.material.opacity = on ? 0.95 : 0;
  }
}

/** Four-legged braced tower. `open` leaves the front (z+) face clear for the travelling gear. */
function tower(b: Build, m: THREE.Material, o: { w0: number; d0: number; w1: number; d1: number; h: number; bays: number; z: number; leg: number; open: boolean }) {
  const at = (u: number, sx: number, sz: number): [number, number, number] => {
    const w = o.w0 + (o.w1 - o.w0) * u;
    const d = o.d0 + (o.d1 - o.d0) * u;
    return [(sx * w) / 2, u * o.h, o.z + (sz * d) / 2];
  };
  const cs: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of cs) {
    b.beam(m, at(0, sx, sz), at(1, sx, sz), o.leg);
    for (let i = 1; i < o.bays; i += 2) {
      const p = at(i / o.bays, sx, sz);
      b.box(m, o.leg * 1.6, o.leg * 1.4, o.leg * 1.6, p[0], p[1] - o.leg * 0.7, p[2]);
    }
  }
  for (let i = 0; i <= o.bays; i++) {
    const u = i / o.bays;
    for (let k = 0; k < 4; k++) {
      const front = k === 2;
      const a = cs[k];
      const c = cs[(k + 1) % 4];
      if (front && (o.open ? i < o.bays - 1 : i < 2)) continue;
      b.beam(m, at(u, ...a), at(u, ...c), o.leg * 0.62);
      if (i < o.bays) {
        const w = (i + 1) / o.bays;
        // K-bracing: both diagonals meet in the middle of the girt above.
        const A = at(u, ...a);
        const B = at(u, ...c);
        const P = at(w, ...a);
        const Q = at(w, ...c);
        const mid: [number, number, number] = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2];
        b.rod(m, A, mid, o.leg * 0.24, 6);
        b.rod(m, B, mid, o.leg * 0.24, 6);
      }
    }
  }
}

export type DrillFloorInput = {
  t: number;
  dt: number;
  /** Travelling block height, 0 low to 1 high. */
  frac: number;
  rpm: number;
  /** A pipe hangs in the top drive. */
  stringIn: boolean;
  /** Share of the drill string standing in the derrick. */
  racked: number;
  /** Casing instead of drill pipe. */
  casing: boolean;
  tripping: boolean;
  /** Jars firing: the whole block jumps. */
  jar: number;
  busy: boolean;
};

export type DrillSpec = {
  kind: "mast" | "derrick";
  height: number;
  floorW: number;
  floorD: number;
  paint: THREE.Material;
  accent: THREE.Material;
  /** Gaps in the side rails and windwalls where stairs land: side -1 left, 1 right. */
  openings?: { side: 1 | -1; z: number; w: number }[];
};

/** Split the run [a, b] along z around the openings on one side. */
function around(a: number, b: number, side: 1 | -1, open: DrillSpec["openings"] = []) {
  let runs: [number, number][] = [[Math.min(a, b), Math.max(a, b)]];
  for (const o of open.filter((x) => x.side === side)) {
    const lo = o.z - o.w / 2;
    const hi = o.z + o.w / 2;
    runs = runs.flatMap(([p, q]): [number, number][] => {
      if (hi <= p || lo >= q) return [[p, q]];
      const parts: [number, number][] = [
        [p, Math.max(p, lo)],
        [Math.min(q, hi), q],
      ];
      return parts.filter(([u, v]) => v - u > 0.2);
    });
  }
  return runs;
}

export class DrillPackage {
  /** Tower, hoisting gear and racked pipe: origin on the drill floor at the well centre. */
  readonly tower = new THREE.Group();
  /** Drill floor equipment, same origin. */
  readonly floor = new THREE.Group();
  readonly cabinTop: THREE.Vector3;
  private spec: DrillSpec;
  private block = new THREE.Group();
  private lines: THREE.Mesh[] = [];
  private fast: THREE.Mesh;
  private pipe: THREE.Mesh;
  private casing: THREE.Mesh;
  private hose: Hose;
  private loop: Hose;
  private stands: THREE.InstancedMesh;
  private roughneck = new THREE.Group();
  private slips: THREE.Object3D;
  private table = new THREE.Group();
  private drum = new THREE.Group();
  private hands: THREE.Group[] = [];
  private derrickman: THREE.Group;
  private by = 20;
  private conn = 0;
  private readonly crownY: number;
  private readonly standN = 56;

  constructor(spec: DrillSpec, lights: RigLights) {
    this.spec = spec;
    const H = spec.height;
    const mast = spec.kind === "mast";
    const zc = mast ? -1.9 : 0;
    this.crownY = H + 1.1;

    /* ----- tower ----- */
    const b = new Build();
    if (mast) tower(b, spec.paint, { w0: 5.8, d0: 3.4, w1: 4.8, d1: 3, h: H, bays: 13, z: zc, leg: 0.3, open: true });
    else tower(b, spec.paint, { w0: spec.floorW * 0.74, d0: spec.floorW * 0.74, w1: 3.6, d1: 3.6, h: H, bays: 14, z: zc, leg: 0.34, open: false });
    // Crown: beams, sheave cluster, platform and rails.
    b.box(spec.accent, 4.6, 0.7, 4, 0, H, mast ? -0.9 : 0);
    for (let k = -3; k <= 3; k++) b.hcyl(STEEL(), 0.72, 0.14, k * 0.26, H + 1.15, 0, "x", 22);
    b.hcyl(DARK(), 0.14, 2.4, 0, H + 1.15, 0, "x", 10);
    for (const s of [-1.15, 1.15]) b.box(spec.accent, 0.22, 1, 1.2, s, H + 0.6, 0);
    b.rail([[-2.6, H + 0.7, 1.5], [2.6, H + 0.7, 1.5], [2.6, H + 0.7, -3], [-2.6, H + 0.7, -3], [-2.6, H + 0.7, 1.5]]);
    b.rod(WHITE(), [0, H + 0.7, -2], [0, H + 5.2, -2], 0.05);
    // Guide rails for the top drive, standpipe up one leg, ladder up the back.
    const rz = mast ? -0.95 : -1.5;
    for (const s of [-0.75, 0.75]) b.beam(STEEL(), [s, 2.2, rz], [s, H, rz], 0.16);
    for (let y = 4; y < H; y += 5) b.beam(STEEL(), [-1.8, y, rz - 0.2], [1.8, y, rz - 0.2], 0.12);
    const spx = mast ? 2.55 : spec.floorW * 0.3;
    const spTop = H * 0.44;
    b.pipe(STEEL(), [[spx, 0, rz], [spx - 0.15, spTop, rz], [spx - 0.45, spTop + 0.5, rz + 0.3], [spx - 0.7, spTop + 0.1, rz + 0.5]], 0.09);
    b.cyl(CHROME(), 0.18, 0.08, spx, 1.8, rz + 0.18, 0.18, 14);
    b.ladder(mast ? -2.2 : -spec.floorW * 0.3, 0.2, mast ? zc - 1.8 : -spec.floorW * 0.33, H * 0.94, -1);
    // Racking board with fingers at triple height.
    const my = 25.2;
    const mz = mast ? -3.1 : -2.6;
    const mw = mast ? 3.3 : 3.7;
    b.box(GRATE(), 1.1, 0.08, 2.2, 0, my, mz + 0.2);
    for (const s of [-1, 1]) {
      b.box(GRATE(), 0.7, 0.08, 4.2, s * (mw + 0.2), my, mz + 0.9);
      for (let k = 0; k < 8; k++) b.box(YELLOW(), mw - 0.9, 0.1, 0.07, s * (mw * 0.5 + 0.45), my, mz - 0.6 + k * 0.34);
      b.rail([[s * (mw + 0.55), my, mz + 2.9], [s * (mw + 0.55), my, mz - 1.1]]);
    }
    b.rail([[-mw - 0.55, my, mz - 1.1], [mw + 0.55, my, mz - 1.1]]);
    if (mast) for (const s of [-1, 1]) b.beam(spec.paint, [s * (mw + 0.4), my, mz + 2.4], [s * 2.6, my + 4, zc + 1.5], 0.14);
    // Windwall around the racking board.
    const wall = mat("#c9ccc9", { metal: 0.45, rough: 0.5 });
    b.box(wall, mw * 2 + 1.1, 2, 0.06, 0, my + 0.1, mz - 1.15);
    this.tower.add(b.done());
    for (let y = 7; y < H; y += 7.5) {
      const w = mast ? 2.75 : (spec.floorW * 0.74 * (1 - y / H) + 3.6 * (y / H)) / 2;
      lights.lamp(-w, y, mast ? -0.1 : w, false, this.tower);
      lights.lamp(w, y, mast ? -0.1 : w, false, this.tower);
    }
    lights.lamp(0, H + 5.3, -2, true, this.tower);
    lights.lamp(0, my - 0.8, 1.2, true, this.tower);

    /* ----- travelling block & top drive ----- */
    const td = new Build();
    const blue = mat("#1f5fa8", { metal: 0.45, rough: 0.4 });
    td.cyl(CHROME(), 0.14, 0.9, 0, 0, 0, 0.14, 12);
    td.cyl(STEEL(), 0.3, 0.5, 0, 0.5, 0, 0.26, 14);
    td.box(DARK(), 0.95, 0.7, 0.7, 0, 0.75, 0.05);
    td.box(blue, 1.35, 1, 1.15, 0, 1.45, 0);
    td.cyl(blue, 0.42, 1.15, -0.42, 2.45, 0, 0.42, 18);
    td.cyl(blue, 0.42, 1.15, 0.42, 2.45, 0, 0.42, 18);
    for (const s of [-0.42, 0.42]) td.cyl(DARK(), 0.3, 0.35, s, 3.6, 0, 0.3, 14);
    td.cyl(STEEL(), 0.16, 1, 0, 2.45, 0.1, 0.16, 12);
    td.pipe(STEEL(), [[0, 3.4, 0.1], [0, 3.9, 0.1], [0.65, 4.05, 0.1], [0.95, 3.6, 0.1]], 0.08);
    // Dolly rollers on the guide rails.
    td.box(DARK(), 1.7, 0.25, 0.3, 0, 1.2, rz + 0.3);
    td.box(DARK(), 1.7, 0.25, 0.3, 0, 2.5, rz + 0.3);
    for (const s of [-0.8, 0.8]) td.beam(DARK(), [s, 1.2, rz + 0.3], [s * 0.6, 1.9, -0.4], 0.14);
    // Links and elevator.
    for (const s of [-0.36, 0.36]) td.rod(CHROME(), [s, 0.95, 0], [s, -1.7, 0], 0.055, 8);
    td.box(RED(), 0.95, 0.32, 0.42, 0, -2, 0);
    // Hook, becket and the block itself.
    for (const s of [-0.5, 0.5]) td.rod(STEEL(), [s, 2.6, 0.35], [s * 0.35, 4.9, 0], 0.07, 8);
    td.cyl(STEEL(), 0.26, 0.7, 0, 4.7, 0, 0.26, 14);
    td.box(YELLOW(), 1.5, 1.75, 0.5, 0, 5.35, 0);
    td.hcyl(YELLOW(), 0.85, 1.55, 0, 6.2, 0, "x", 26);
    for (let k = -2; k <= 2; k++) td.hcyl(DARK(), 0.87, 0.07, k * 0.3, 6.2, 0, "x", 26);
    td.hcyl(STEEL(), 0.2, 1.8, 0, 6.2, 0, "x", 14);
    this.block.add(td.done());
    this.tower.add(this.block);

    // Drilling lines between crown and block, plus the fast line to the drawworks.
    const lineGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
    lineGeo.translate(0, 0.5, 0);
    for (let k = 0; k < 10; k++) {
      const l = new THREE.Mesh(lineGeo, RUBBER());
      l.position.set(-0.6 + Math.floor(k / 2) * 0.3, 0, k % 2 ? 0.6 : -0.6);
      this.lines.push(l);
      this.tower.add(l);
    }
    this.fast = new THREE.Mesh(lineGeo, RUBBER());
    const fa = new THREE.Vector3(0.9, H + 1.1, -0.7);
    const fb = new THREE.Vector3(mast ? -2.4 : -spec.floorW * 0.32, 1.9, mast ? -3.2 : -spec.floorD * 0.28);
    this.fast.position.copy(fb);
    this.fast.scale.y = fa.distanceTo(fb);
    this.fast.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fa.clone().sub(fb).normalize());
    this.tower.add(this.fast);

    // Drill pipe in the top drive, or casing.
    const pipeGeo = new THREE.CylinderGeometry(0.085, 0.085, 1, 12);
    pipeGeo.translate(0, 0.5, 0);
    this.pipe = new THREE.Mesh(pipeGeo, mat("#8d959c", { metal: 0.85, rough: 0.3 }));
    const casGeo = new THREE.CylinderGeometry(0.2, 0.2, 1, 16);
    casGeo.translate(0, 0.5, 0);
    this.casing = new THREE.Mesh(casGeo, mat("#6f7f74", { metal: 0.6, rough: 0.45 }));
    this.pipe.castShadow = this.casing.castShadow = true;
    this.tower.add(this.pipe, this.casing);

    // Rotary hose and the power service loop.
    this.hose = new Hose(0.085, RUBBER(), 26);
    this.loop = new Hose(0.11, mat("#22262b", { metal: 0.1, rough: 0.7 }), 26);
    this.tower.add(this.hose.mesh, this.loop.mesh);
    this.hose.mesh.userData.from = new THREE.Vector3(spx - 0.7, spTop, rz + 0.5);
    this.loop.mesh.userData.from = new THREE.Vector3(mast ? -2.4 : -spec.floorW * 0.28, H * 0.5, rz);

    // Stands of pipe racked back on both sides.
    const sg = new THREE.CylinderGeometry(0.075, 0.075, 26.4, 7);
    sg.translate(0, 13.2, 0);
    this.stands = new THREE.InstancedMesh(sg, mat("#77726a", { metal: 0.7, rough: 0.42 }), this.standN);
    this.stands.castShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const r = rng(4);
    for (let i = 0; i < this.standN; i++) {
      const side = i % 2 ? 1 : -1;
      const j = i >> 1;
      const col = j % 7;
      const row = Math.floor(j / 7);
      const x = side * (1.15 + row * 0.3 + (mast ? 0 : 0.55));
      const z = mz - 0.45 + col * 0.34;
      q.setFromEuler(new THREE.Euler(-0.012 + r() * 0.006, 0, side * (-0.008 - r() * 0.006)));
      m4.compose(new THREE.Vector3(x, 0.15, z + 0.3), q, new THREE.Vector3(1, 1, 1));
      this.stands.setMatrixAt(i, m4);
    }
    this.stands.frustumCulled = false;
    this.tower.add(this.stands);

    const dm = new Build();
    dm.person(0, my + 0.08, mz + 0.9, 0, ORANGE(), RED(), "work");
    this.derrickman = dm.done();
    this.tower.add(this.derrickman);

    /* ----- drill floor ----- */
    const f = new Build();
    const { floorW: W, floorD: D } = spec;
    f.box(DARK(), W, 0.35, D, 0, -0.5, 0);
    f.box(GRATE(), W - 0.3, 0.14, D - 0.3, 0, -0.14, 0);
    for (let x = -W / 2 + 1; x < W / 2; x += 1.3) f.box(DARK(), 0.05, 0.02, D - 0.6, x, 0, 0);
    f.box(mat("#57402a", { metal: 0, rough: 0.95 }), 4.4, 0.1, 3, 0, 0, mz + 0.6);
    // Rotary table, mouse hole, rat hole.
    f.cyl(DARK(), 1.25, 0.12, 0, 0, 0, 1.25, 30);
    f.cyl(STEEL(), 0.16, 1.1, 1.5, 0, 1.2, 0.16, 12);
    f.cyl(STEEL(), 0.14, 0.7, -1.4, 0, 1.4, 0.14, 12);
    // Drawworks: drum housing, motors, brake.
    const dx = -W / 2 + 2.1;
    const dz = -D / 2 + 2.4;
    f.box(DARK(), 3.6, 0.35, 3, dx, 0, dz);
    f.box(BLUE(), 0.35, 2.1, 2.4, dx - 1.1, 0.35, dz);
    f.box(BLUE(), 0.35, 2.1, 2.4, dx + 1.1, 0.35, dz);
    f.box(BLUE(), 2.6, 0.7, 1.4, dx, 0.35, dz - 1.4);
    f.hcyl(mat("#4a5a66"), 0.55, 1.3, dx - 2, 1.2, dz - 0.2, "x", 18);
    f.hcyl(STEEL(), 0.95, 0.2, dx + 1.4, 1.4, dz, "x", 26);
    // Driller's cabin on the right, with sloping glass.
    const cx = W / 2 - 1.9;
    const cz = 0.4 - D / 4;
    f.box(WHITE(), 3.2, 0.9, 3, cx, 0, cz);
    f.box(lights.glass, 3.1, 1.25, 2.9, cx, 0.9, cz);
    f.box(WHITE(), 3.5, 0.25, 3.3, cx, 2.15, cz);
    for (const sx of [-1.55, 0, 1.55]) for (const sz of [-1.45, 1.45]) f.box(WHITE(), 0.1, 1.3, 0.1, cx + sx, 0.9, cz + sz);
    f.box(mat("#c8c8c2"), 1.3, 0.5, 0.9, cx + 0.6, 2.4, cz - 0.6);
    f.person(cx - 0.6, 0.35, cz, -Math.PI / 2, mat("#25476f", { metal: 0, rough: 0.8 }), WHITE(), "work");
    this.cabinTop = new THREE.Vector3(cx + 1, 2.75, cz + 1);
    lights.beaconAt(cx + 1, 2.7, cz + 1, this.floor);
    // Tool lockers, pipe bins, fire point, pump control.
    f.box(RED(), 0.9, 1.1, 0.5, W / 2 - 0.7, 0, D / 2 - 1.6);
    f.box(BLUE(), 1.7, 0.8, 0.7, -W / 2 + 1.4, 0, D / 2 - 0.9);
    f.cyl(RED(), 0.12, 0.6, W / 2 - 0.5, 0, D / 2 - 0.5, 0.12, 8);
    // Windwalls at the back and left, open V-door in the middle of the back.
    const ww = mat("#b9c0c2", { metal: 0.4, rough: 0.5 });
    for (const s of [-1, 1]) {
      f.box(ww, W / 2 - 1.5, 2.6, 0.06, s * (W / 4 + 0.75), 0, -D / 2 + 0.05);
      for (let k = 0.4; k < W / 2 - 1.5; k += 0.5) f.box(ww, 0.14, 2.6, 0.05, s * (1.5 + k), 0, -D / 2 + 0.1);
    }
    const open = spec.openings;
    for (const [a, b] of around(-D * 0.27 - D * 0.225, -D * 0.27 + D * 0.225, -1, open)) f.box(ww, 0.06, 2.6, b - a, -W / 2 + 0.05, 0, (a + b) / 2);
    for (const [a, b] of around(-D * 0.04, D / 2 - 0.1, -1, open)) f.rail([[-W / 2 + 0.1, 0, a], [-W / 2 + 0.1, 0, b]]);
    f.rail([[-W / 2 + 0.1, 0, D / 2 - 0.1], [W / 2 - 2.2, 0, D / 2 - 0.1]]);
    for (const [a, b] of around(cz + 1.8, D / 2 - 0.1, 1, open)) f.rail([[W / 2 - 0.1, 0, b], [W / 2 - 0.1, 0, a]]);
    // Self-closing safety gates at the stair landings, swung open.
    for (const o of open ?? []) {
      const x = o.side * (W / 2 - 0.1);
      f.rod(YELLOW(), [x, 0.55, o.z - o.w / 2], [x - o.side * 0.75, 0.55, o.z - o.w / 2 - 0.1], 0.03, 5);
      f.rod(YELLOW(), [x, 1.0, o.z - o.w / 2], [x - o.side * 0.75, 1.0, o.z - o.w / 2 - 0.1], 0.03, 5);
    }
    // Manual tongs hanging from the tower.
    for (const s of [-1, 1]) {
      f.rod(RUBBER(), [s * 2.3, 1.2, 1.1], [s * 2.5, 12, 0.4], 0.015, 4);
      f.box(RED(), 1.3, 0.16, 0.22, s * 2, 1.1, 1.05);
      f.cyl(DARK(), 0.26, 0.2, s * 1.45, 1.08, 1, 0.26, 10);
    }
    this.floor.add(f.done());

    const tb = new Build();
    tb.torus(YELLOW(), 1.06, 0.07, 0, 0.16, 0, "y", 32);
    tb.cyl(STEEL(), 0.95, 0.1, 0, 0.1, 0, 0.95, 30);
    for (let k = 0; k < 4; k++) tb.box(DARK(), 0.24, 0.05, 0.24, Math.cos((k * Math.PI) / 2) * 0.7, 0.2, Math.sin((k * Math.PI) / 2) * 0.7);
    this.table.add(tb.done());
    this.floor.add(this.table);

    const sb = new Build();
    sb.cyl(mat("#50555a", { metal: 0.8 }), 0.2, 0.34, 0, 0.2, 0, 0.32, 14);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      sb.rod(YELLOW(), [Math.cos(a) * 0.28, 0.5, Math.sin(a) * 0.28], [Math.cos(a) * 0.62, 0.85, Math.sin(a) * 0.62], 0.025, 5);
    }
    this.slips = sb.done();
    this.floor.add(this.slips);

    const rn = new Build();
    rn.box(DARK(), 0.9, 0.16, 1.1, 1.6, 0.02, 0);
    rn.box(RED(), 0.5, 1.9, 0.6, 1.6, 0.16, 0);
    rn.box(YELLOW(), 1.5, 0.22, 0.34, 0.85, 1.35, 0);
    rn.box(RED(), 0.75, 0.5, 0.85, 0.36, 0.95, 0);
    rn.box(STEEL(), 0.7, 0.28, 0.75, 0.36, 0.62, 0);
    rn.hcyl(CHROME(), 0.06, 1.1, 0.9, 1.1, 0.25, "x", 8);
    this.roughneck.add(rn.done());
    this.floor.add(this.roughneck);

    const dr = new Build();
    dr.hcyl(mat("#5b4a3a", { metal: 0.6 }), 0.62, 1.8, 0, 0, 0, "x", 24);
    for (const s of [-0.95, 0.95]) dr.hcyl(STEEL(), 0.92, 0.1, s, 0, 0, "x", 26);
    for (let k = 0; k < 8; k++) dr.hcyl(RUBBER(), 0.64, 0.05, -0.8 + k * 0.22, 0, 0, "x", 24);
    for (let k = 0; k < 6; k++) dr.box(DARK(), 0.12, 0.16, 0.16, 0.95, Math.sin((k * Math.PI) / 3) * 0.75 - 0.08, Math.cos((k * Math.PI) / 3) * 0.75);
    this.drum.add(dr.done());
    this.drum.position.set(dx, 1.4, dz);
    this.floor.add(this.drum);

    // Floorhands who step in for connections.
    for (const [x, z, ry, suit] of [
      [-1.5, 1.6, 2.4, ORANGE()],
      [-2.3, -0.2, 1.6, ORANGE()],
      [2.9, 2.2, -2.2, mat("#25476f", { metal: 0, rough: 0.8 })],
    ] as [number, number, number, THREE.Material][]) {
      const pb = new Build();
      pb.person(0, 0, 0, 0, suit, YELLOW(), "work");
      const g = pb.done();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      g.userData.home = g.position.clone();
      this.hands.push(g);
      this.floor.add(g);
    }
    lights.lamp(-W / 2 + 0.6, 4.6, D / 2 - 0.6, true, this.floor);

    // Pick anchors and labels for the guide.
    tag(this.tower, "mast", null, 0, H * 0.25, zc, { r: 6 });
    tag(this.tower, "mast", null, 0, H * 0.5, zc, { r: 6 });
    tag(this.tower, "mast", mast ? "Mast" : "Derrick", 0, H * 0.78, zc, { r: 6, range: MID });
    tag(this.tower, "crown", "Crown block", 0, H + 1.4, 0, { r: 3.2, range: MID * 0.7, ly: 1.6 });
    tag(this.tower, "monkeyboard", "Racking board", mw + 0.4, my + 0.3, mz + 0.6, { r: 3.4, ly: 1.2 });
    tag(this.tower, "standpipe", "Standpipe", spx, spTop * 0.55, rz, { r: 1.8, range: NEAR * 0.7 });
    tag(this.block, "topdrive", "Top drive", 0, 2.4, 0, { r: 2.6, ly: 2.2 });
    tag(this.floor, "rotary", "Rotary table", 0, 0.4, 0, { r: 1.4, range: NEAR * 0.55, ly: -0.2 });
    tag(this.floor, "slips", null, 0, 0.7, 0, { r: 0.9 });
    tag(this.floor, "mousehole", null, 1.5, 0.4, 1.2, { r: 0.8 });
    tag(this.floor, "tongs", null, -2, 1, 0.4, { r: 1 });
    tag(this.roughneck, "roughneck", "Iron roughneck", 1.1, 1.2, 0, { r: 1.3, range: NEAR * 0.6, ly: 1.4 });
    tag(this.floor, "drawworks", "Drawworks", dx, 1.5, dz, { r: 2.4, range: NEAR * 0.8, ly: 1.6 });
    tag(this.floor, "doghouse", "Driller's cabin", cx, 1.4, cz, { r: 2.4, range: NEAR * 0.8, ly: 2.4 });
  }

  /** Height range of the block above the floor. */
  private target(frac: number) {
    return 2.6 + frac * (Math.min(this.spec.height - 9.5, 30) - 2.6);
  }

  update(a: DrillFloorInput) {
    const goal = this.target(a.frac);
    const up = goal > this.by + 0.4;
    const v = up ? 26 : 34;
    const step = THREE.MathUtils.clamp(goal - this.by, -v * a.dt, v * a.dt);
    this.by += Math.abs(goal - this.by) > 40 ? goal - this.by : step;
    // Making a connection: block travelling up with the string hung in the slips.
    this.conn += ((up && a.stringIn ? 1 : 0) - this.conn) * Math.min(1, a.dt * 5);
    const jar = a.jar * 0.5;
    const by = this.by + jar;
    this.block.position.y = by;
    const spin = (a.rpm / 60) * a.dt * Math.PI * 2 * (1 - this.conn);
    this.pipe.visible = a.stringIn && !a.casing;
    this.casing.visible = a.stringIn && a.casing;
    this.pipe.scale.y = this.casing.scale.y = Math.max(0.1, by + 0.05);
    this.pipe.rotation.y += spin;
    this.table.rotation.y += spin;
    this.slips.visible = this.conn > 0.3 || !a.stringIn;
    this.drum.rotation.x += (step / 0.62) * 3;
    const lineTop = this.crownY;
    const lineBase = by + 6.4;
    for (const l of this.lines) {
      l.position.y = lineBase;
      l.scale.y = Math.max(0.1, lineTop - lineBase);
    }
    const head = new THREE.Vector3(0.95, by + 3.55, 0.1);
    this.hose.set(this.hose.mesh.userData.from as THREE.Vector3, head, 7, 5.5, new THREE.Vector3(0.9, 0, 0.8));
    this.loop.set(this.loop.mesh.userData.from as THREE.Vector3, new THREE.Vector3(-0.7, by + 3, -0.3), 6, 6, new THREE.Vector3(-0.5, 0, 0.5));
    this.stands.count = Math.round(THREE.MathUtils.clamp(a.racked, 0, 1) * this.standN);
    const k = smooth(this.conn);
    this.roughneck.position.x = THREE.MathUtils.lerp(1.5, 0, k);
    this.derrickman.visible = a.tripping;
    for (let i = 0; i < this.hands.length; i++) {
      const g = this.hands[i];
      const home = g.userData.home as THREE.Vector3;
      const near = i < 2 ? k * 0.35 : 0;
      g.position.x = home.x * (1 - near) + Math.sin(a.t * 0.5 + i * 2) * 0.12 * (a.busy ? 1 : 0.4);
      g.position.z = home.z * (1 - near) + Math.cos(a.t * 0.4 + i) * 0.1;
      g.rotation.z = Math.sin(a.t * 1.3 + i) * 0.02;
    }
  }
}
