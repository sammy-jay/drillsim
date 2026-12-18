import * as THREE from "three";
import type { Env } from "@/lib/field/model";
import { B, C, Cy, Flame, Hc, Stream, easeOutBack, fresh, halo, hullGeo, label, lattice, mat, seg, smooth, vessel } from "./kit";
import { makeTruck } from "./rigs";

export type FacilityInput = {
  t: number;
  dt: number;
  night: number;
  seabedY: number;
  /** 0..1 progress of the tree install and of commissioning. */
  tree: number;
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

function surfaceTree() {
  const g = new THREE.Group();
  const red = mat("#c23b22", { metal: 0.5, rough: 0.4 });
  const steel = mat(C.steel, { metal: 0.85, rough: 0.3 });
  g.add(Cy(1.2, 1, steel, 0, 0, 0));
  g.add(Cy(0.55, 4.2, red, 0, 1, 0));
  for (const y of [1.8, 3.1]) {
    g.add(Hc(0.75, 0.5, mat(C.yellow), 0, y, 0.6, "z", 14));
  }
  g.add(Hc(0.32, 3, red, 1.4, 3.8, 0, "x"));
  g.add(Hc(0.7, 0.35, mat(C.yellow), 2.2, 4.4, 0, "x", 14));
  g.add(Cy(0.65, 0.6, steel, 0, 5.2, 0));
  return g;
}

function subseaTree() {
  const g = new THREE.Group();
  g.add(B(9, 1, 9, mat(C.darkSteel, { metal: 0.6 }), 0, 0, 0));
  g.add(lattice(8, 7, 6, 2, mat(C.yellow, { metal: 0.5 }), 0.4));
  g.children[1].position.y = 1;
  g.add(Cy(1.4, 7, mat("#d0d3d6", { metal: 0.8, rough: 0.3 }), 0, 1, 0));
  g.add(B(3, 2, 3, mat("#c23b22"), 2.5, 3, 0));
  return g;
}

function makeROV() {
  const g = new THREE.Group();
  g.add(B(3.6, 2.2, 5, mat(C.yellow, { metal: 0.3 }), 0, 0, 0));
  g.add(B(3.8, 0.8, 5.2, mat(C.dark), 0, -0.6, 0));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), fresh("#ffffff", { emissive: "#fff3c8", ei: 6 }));
  lamp.position.set(0, 1, 2.7);
  g.add(lamp);
  const l = new THREE.SpotLight("#fff3d6", 1800, 70, 0.5, 0.6, 1.4);
  l.position.set(0, 1, 2.7);
  l.target.position.set(0, -6, 16);
  g.add(l, l.target);
  return g;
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

  const tree = surfaceTree();
  tree.position.set(0, 0.3, 0);
  group.add(tree);
  const lTree = label("Christmas tree", "default");
  lTree.position.set(2.5, 7, 0);
  tree.add(lTree);
  labels.push(lTree);

  const parts: { obj: THREE.Object3D; at: number }[] = [];
  const add = (obj: THREE.Object3D, at: number) => {
    site.add(obj);
    parts.push({ obj, at });
    return obj;
  };

  add(B(130, 0.5, 90, mat(C.concrete, { metal: 0, rough: 1 }), 20, -0.2, 0), 0);
  // Manifold & separation train.
  const steel = mat(C.steel, { metal: 0.8, rough: 0.35 });
  add(B(8, 1.2, 5, mat(C.darkSteel), -32, 0.3, 14), 0.06);
  add(vessel(2, 14, mat(C.white, { metal: 0.5, rough: 0.35 }), -12, 4, 14, "x"), 0.12);
  add(B(16, 1.6, 5, steel, -12, 0.3, 14), 0.1);
  add(Cy(2.4, 11, mat("#d8d2c4", { metal: 0.5 }), 6, 0.3, 14), 0.18);
  add(Cy(1.2, 8, mat(C.white, { metal: 0.5 }), 6, 0.3, 4), 0.22);
  add(Cy(3.4, 5, mat("#4f7d95", { metal: 0.4 }), -14, 0.3, -4), 0.26);
  // Storage tanks.
  const levels: THREE.Mesh[] = [];
  [
    [28, 18],
    [44, 18],
    [28, 2],
    [44, 2],
  ].forEach(([x, z], i) => {
    const t = new THREE.Group();
    t.add(Cy(6, 10, mat("#dedcd3", { metal: 0.4, rough: 0.5 }), 0, 0, 0));
    t.add(Cy(6.2, 0.6, mat("#b9b6ac", { metal: 0.4 }), 0, 10, 0, 5.4));
    const lv = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.3), fresh("#39e07d", { emissive: "#39e07d", ei: 1.4 }));
    lv.geometry.translate(0, 0.5, 0);
    lv.position.set(0, 0.3, 6.05);
    t.add(lv);
    levels.push(lv);
    t.position.set(x, 0.3, z);
    add(t, 0.32 + i * 0.05);
  });
  // Pipe rack & compressors & control room.
  add(B(54, 0.8, 1.6, steel, 8, 5.5, 26), 0.5);
  for (let x = -18; x <= 34; x += 8) add(B(0.6, 5.5, 1.4, mat(C.darkSteel), x, 0.3, 26), 0.48);
  add(B(10, 4, 7, mat(C.white), -34, 0.3, -18), 0.56);
  add(B(8, 3.6, 5, mat(C.blue, { metal: 0.5 }), -20, 0.3, -22), 0.6);
  add(B(8, 3.6, 5, mat(C.blue, { metal: 0.5 }), -8, 0.3, -22), 0.62);
  add(B(14, 0.4, 10, mat("#3e3b36"), 68, 0.25, 10), 0.66);
  // Flare stack, away from everything.
  const flareG = new THREE.Group();
  flareG.position.set(75, 0, -32);
  flareG.add(Cy(0.8, 32, mat(C.darkSteel, { metal: 0.7 }), 0, 0, 0, 0.6));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const guy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 36, 4), mat("#333"));
    guy.position.set(Math.cos(a) * 9, 16, Math.sin(a) * 9);
    guy.lookAt(0, 32, 0);
    guy.rotateX(Math.PI / 2);
    flareG.add(guy);
  }
  const flare = new Flame(260, 1.2);
  flare.object.position.y = 32;
  flareG.add(flare.object);
  add(flareG, 0.72);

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
    g.add(Cy(0.15, 9, mat(C.darkSteel), 0, 0, 0));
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

  // Flowline from the tree to the manifold.
  const linePts = [
    new THREE.Vector3(2.6, 3.8, 0),
    new THREE.Vector3(10, 0.8, -6),
    new THREE.Vector3(60, 0.8, -40),
    new THREE.Vector3(O.x - 36, 0.8, O.z + 14),
    new THREE.Vector3(O.x - 32, 1.2, O.z + 14),
  ];
  const flowline = pipeAlong(linePts, 0.35, mat("#3c3f43", { metal: 0.6 }));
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

  const lEPF = label("Early Production Facility", "accent");
  lEPF.position.set(O.x, 30, O.z);
  const lSep = label("3-phase separator", "default");
  lSep.position.set(O.x - 12, 9, O.z + 14);
  const lTreat = label("Heater treater", "default");
  lTreat.position.set(O.x + 6, 14, O.z + 14);
  const lTank = label("Crude storage", "default");
  lTank.position.set(O.x + 36, 14, O.z + 10);
  const lFlare = label("Flare", "default");
  lFlare.position.set(O.x + 75, 36, O.z - 32);
  const lFlow = label("Flowline", "default");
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
      const tk = smooth(a.tree);
      tree.visible = a.tree > 0;
      tree.position.y = 0.3 + (1 - tk) * 12;
      lTree.visible = tree.visible;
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
      lamps.emissiveIntensity = 0.3 + a.night * 5;
      for (const l of lampLights) l.intensity = built ? a.night * 180 : 0;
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
  const hull = new THREE.Mesh(hullGeo(260, 46, 28, 0.12), mat("#3a4651", { metal: 0.4, rough: 0.55 }));
  hull.position.y = -16;
  hull.castShadow = hull.receiveShadow = true;
  g.add(hull);
  const boot = new THREE.Mesh(hullGeo(261, 46.4, 3, 0.12), mat(C.hullRed));
  boot.position.y = -2.5;
  g.add(boot);
  const deck = mat("#6c7276", { metal: 0.5 });
  g.add(B(240, 0.6, 44, deck, -8, 12, 0));
  const modColors = [C.white, C.yellow, C.steel, C.white, C.blue, C.yellow, C.white];
  for (let i = 0; i < 7; i++) {
    const x = -90 + i * 26;
    g.add(B(18, 6 + (i % 3) * 3, 30, mat(modColors[i], { metal: 0.5 }), x, 12.6, 0));
    g.add(lattice(18, 18, 3, 1, mat(C.darkSteel), 0.3));
    g.children[g.children.length - 1].position.set(x, 12.6 + 6 + (i % 3) * 3, 0);
  }
  g.add(B(22, 22, 40, mat(C.white, { metal: 0.2 }), -118, 12.6, 0));
  g.add(Cy(5, 3, mat("#2f3f33"), -118, 34.6, 0));
  const flareTower = lattice(5, 2, 48, 8, mat(C.darkSteel), 0.4);
  flareTower.position.set(-100, 12.6, 18);
  g.add(flareTower);
  const flame = new Flame(280, 1.6);
  flame.object.position.set(-100, 61, 18);
  g.add(flame.object);
  const turret = Cy(8, 18, mat(C.darkSteel, { metal: 0.6 }), 118, 0, 0);
  g.add(turret);
  return { g, flame };
}

function makeShuttle() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo(220, 40, 22, 0.15), mat("#7a2a24", { metal: 0.35 }));
  hull.position.y = -10;
  hull.castShadow = true;
  g.add(hull);
  g.add(B(200, 0.6, 38, mat("#5d6a61"), 0, 12, 0));
  g.add(B(20, 20, 30, mat(C.white), -90, 12.6, 0));
  g.add(Cy(2.5, 10, mat(C.dark), -96, 32, 0));
  return g;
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
  let tree: THREE.Group;
  let rov: THREE.Group | null = null;
  if (env === "shallow") {
    const jacket = lattice(22, 12, 54, 6, mat(C.yellow, { metal: 0.5 }), 0.8);
    jacket.position.y = sea;
    platform.add(jacket);
    platform.add(B(20, 1.2, 20, mat("#6c7276", { metal: 0.5 }), 0, 17.4, 0));
    platform.add(B(8, 4, 6, mat(C.white), -5, 18.6, -5));
    platform.add(Cy(4.5, 0.4, mat("#2f3f33"), 5, 22.6, -5));
    platform.add(B(5, 4, 4, mat(C.white), -5, 22.6, -5));
    tree = surfaceTree();
    tree.position.set(0, 18.6, 0);
    platform.add(tree);
    group.add(platform);
    wellTop = new THREE.Vector3(2, 18, 0);
  } else {
    tree = subseaTree();
    tree.position.set(0, sea, 0);
    group.add(tree);
    rov = makeROV();
    group.add(rov);
    wellTop = new THREE.Vector3(0, sea + 4, 0);
  }
  const lTree = label(env === "shallow" ? "Wellhead platform" : "Subsea tree", "accent");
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
  const lFlow = label(env === "deep" ? "Flowline & lazy-wave riser" : "Subsea pipeline & riser", "default");
  lFlow.position.copy(seabedEnd).add(new THREE.Vector3(0, 10, 0));
  group.add(lFlow);
  labels.push(lFlow);

  const { g: fpso, flame } = makeFPSO();
  fpso.rotation.y = heading;
  group.add(fpso);
  const lF = label("FPSO · floating production, storage & offloading", "accent");
  lF.position.set(0, 80, 0);
  fpso.add(lF);
  labels.push(lF);
  const shuttle = makeShuttle();
  group.add(shuttle);
  const hawser = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.4), mat("#e8e3d0"));
  group.add(hawser);
  const lS = label("Shuttle tanker", "default");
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
      const tk = smooth(a.tree);
      if (env === "shallow") {
        platform.visible = a.tree > 0;
        platform.position.y = (1 - tk) * -80;
        tree.visible = a.tree > 0.5;
      } else {
        tree.visible = a.tree > 0;
        tree.position.y = sea + (1 - tk) * 60;
        if (rov) {
          rov.visible = a.tree > 0 && a.tree < 1;
          rov.position.set(14 + Math.sin(a.t * 0.7) * 3, sea + 8 + Math.sin(a.t * 1.3), 10 + Math.cos(a.t * 0.5) * 3);
          rov.lookAt(0, sea + 4, 0);
        }
      }
      lTree.visible = a.tree >= 1;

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
      for (const l of fpsoLamps) l.intensity = c >= 1 ? a.night * 400 : 0;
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
