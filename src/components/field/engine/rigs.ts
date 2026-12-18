import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { StageId } from "@/lib/field/model";
import { B, C, Cy, Flame, Hc, easeOutBack, fresh, halo, hullGeo, label, lattice, mat, seg, smooth, triLeg, vessel } from "./kit";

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

/* ------------------------------------------------------------------ */
/* Shared rig parts                                                    */
/* ------------------------------------------------------------------ */

class RigLights {
  lamps: THREE.MeshStandardMaterial;
  lights: THREE.PointLight[] = [];
  beacon: THREE.MeshStandardMaterial;
  halos: THREE.Sprite[] = [];
  beaconHalos: THREE.Sprite[] = [];
  constructor() {
    this.lamps = fresh("#fff6d8", { emissive: "#fff1c2", ei: 0.2 });
    this.beacon = fresh("#ff3030", { emissive: "#ff2020", ei: 0 });
  }
  lamp(x: number, y: number, z: number, withLight = false, parent: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), this.lamps);
    m.position.set(x, y, z);
    parent.add(m);
    const h = halo("#ffe2a8", withLight ? 9 : 4.5);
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
  /** Red alarm beacon with a flashing glow. */
  beaconAt(x: number, y: number, z: number, parent: THREE.Object3D) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), this.beacon);
    b.position.set(x, y, z);
    parent.add(b);
    const h = halo("#ff2a2a", 10);
    h.position.set(x, y, z);
    parent.add(h);
    this.beaconHalos.push(h);
  }
  update(night: number, alarm: boolean, t: number) {
    this.lamps.emissiveIntensity = 0.3 + night * 5;
    for (const l of this.lights) l.intensity = night * 220;
    for (const h of this.halos) h.material.opacity = night * 0.85;
    const on = alarm && Math.sin(t * 12) > 0;
    this.beacon.emissiveIntensity = alarm ? (on ? 8 : 0.4) : 0;
    for (const h of this.beaconHalos) h.material.opacity = on ? 0.95 : 0;
  }
}

function pipeRack(x: number, z: number, n = 10, len = 18) {
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(0.25, 0.25, len, 8);
    g.rotateZ(Math.PI / 2);
    g.translate(0, 1.4 + Math.floor(i / 5) * 0.5, (i % 5) * 0.55 - 1.1);
    geos.push(g);
  }
  const rack = new THREE.Group();
  const pipes = new THREE.Mesh(mergeGeometries(geos), mat("#6a5a4a", { metal: 0.6, rough: 0.5 }));
  pipes.castShadow = true;
  rack.add(pipes);
  for (const sx of [-1, 1]) rack.add(B(0.4, 1.2, 3.4, mat(C.darkSteel), sx * (len / 2 - 2), 0, 0));
  rack.position.set(x, 0.3, z);
  return rack;
}

export function makeTruck(cargo: "flat" | "tank" | "box" = "flat", color = C.white) {
  const g = new THREE.Group();
  g.add(B(2.6, 2.4, 2.6, mat(color, { metal: 0.3, rough: 0.5 }), 0, 0.9, 5.5));
  g.add(B(2.6, 0.5, 12, mat(C.darkSteel), 0, 0.9, -1));
  if (cargo === "tank") g.add(vessel(1.3, 9, mat("#cfd3d6", { metal: 0.8, rough: 0.3 }), 0, 2.8, -1.5, "z"));
  else if (cargo === "box") g.add(B(2.5, 2.6, 9, mat(C.rigRed), 0, 1.4, -1.5));
  else g.add(B(2.4, 1.8, 7, mat(C.rigRed, { metal: 0.5 }), 0, 1.4, -2));
  const wheel = mat("#151515", { rough: 0.9, metal: 0 });
  for (const z of [5.6, 0, -4.5, -6]) for (const sx of [-1, 1]) g.add(Hc(0.6, 0.5, wheel, sx * 1.3, 0.6, z, "x", 12));
  return g;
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

  const pad = B(124, 0.6, 96, mat(C.gravel, { metal: 0, rough: 1 }), 0, -0.3, -48);
  pad.castShadow = false;
  root.add(pad);
  const cellar = B(4.5, 0.05, 4.5, mat("#1b1a18", { metal: 0, rough: 1 }), 0, 0.3, 0);
  root.add(cellar);
  const conductorTop = Cy(1.1, 0.8, mat(C.darkSteel, { metal: 0.8 }), 0, 0.2, 0);
  root.add(conductorTop);

  const parts: { obj: THREE.Object3D; at: number }[] = [];
  const add = (obj: THREE.Object3D, at: number) => {
    root.add(obj);
    parts.push({ obj, at });
    return obj;
  };
  const anchored = (build: (g: THREE.Group) => void, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    build(g);
    return g;
  };

  const red = mat(C.rigRed, { metal: 0.45, rough: 0.5 });
  const steel = mat(C.steel, { metal: 0.8, rough: 0.35 });
  add(anchored((g) => {
    for (let k = 0; k < 2; k++) g.add(lattice(3, 3, 9.7, 3, red, 0.45));
    g.children[0].position.x = -5.5;
    g.children[1].position.x = 5.5;
    g.children.forEach((c) => (c.scale.z = 4.2));
  }, 0, 0.3, -1), 0.04);
  add(anchored((g) => g.add(B(16, 0.9, 16, steel, 0, -0.9, 0)), 0, FLOOR, -1), 0.1);
  add(B(4.4, 2.6, 3.2, red, 0, FLOOR, -6.6), 0.18);
  const doghouse = add(anchored((g) => {
    g.add(B(6, 3, 4.2, mat(C.white), 0, 0, 0));
    lights.beaconAt(2.4, 3.4, 1.4, g);
  }, 10.8, FLOOR - 0.9, -5), 0.32);
  void doghouse;

  // Mast on a hinge behind the well.
  const pivot = new THREE.Group();
  pivot.position.set(0, FLOOR, -2.4);
  const mastMat = mat(C.orange, { metal: 0.4, rough: 0.5 });
  const mast = lattice(6.2, 2.4, 44, 11, mastMat, 0.42, "front");
  pivot.add(mast);
  pivot.add(B(3.2, 1.6, 3.2, mastMat, 0, 44, 0));
  pivot.add(B(4, 0.3, 1.6, steel, 0, 26, 2.2));
  for (let y = 6; y < 44; y += 6) {
    lights.lamp(-1.6, y, 1.6, false, pivot);
    lights.lamp(1.6, y, 1.6, false, pivot);
  }
  lights.lamp(0, 45.6, 0, true, pivot);
  const block = new THREE.Group();
  block.add(B(1.9, 2.2, 1.7, mat(C.yellow, { metal: 0.5 }), 0, 0, 0));
  block.add(B(1.4, 2.8, 1.3, mat(C.orange, { metal: 0.5 }), 0, -2.8, 0));
  block.position.set(0, 30, 2.4);
  pivot.add(block);
  const lineGeo = new THREE.BoxGeometry(0.12, 1, 0.12);
  lineGeo.translate(0, 0.5, 0);
  const drillLine = new THREE.Mesh(lineGeo, mat("#2b2b2b"));
  drillLine.position.set(0, 0, 2.4);
  pivot.add(drillLine);
  const standGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 8);
  standGeo.translate(0, 0.5, 0);
  const stand = new THREE.Mesh(standGeo, mat("#7e868e", { metal: 0.8, rough: 0.3 }));
  stand.position.set(0, 0, 2.4);
  pivot.add(stand);
  add(pivot, 0.26);

  // BOP in the cellar.
  const bop = new THREE.Group();
  const bopRed = mat("#c2361f", { metal: 0.5, rough: 0.45 });
  bop.add(Cy(1.0, 1.0, steel, 0, 0, 0));
  bop.add(B(3.6, 1.2, 1.8, bopRed, 0, 1.2, 0));
  bop.add(B(3.6, 1.2, 1.8, bopRed, 0, 2.6, 0));
  bop.add(Cy(1.7, 2.4, bopRed, 0, 4.0, 0, 1.3));
  bop.add(Cy(0.7, 3.2, steel, 0, 6.4, 0));
  root.add(bop);

  // Mud system and power.
  const tankMat = mat("#5a7666", { metal: 0.4, rough: 0.6 });
  [-4, -9, -14].forEach((z, i) => add(B(12, 3.2, 3.8, tankMat, 21, 0.3, z), 0.4 + i * 0.04));
  add(B(4.4, 2.6, 4, mat(C.white), 14.5, 3.5, -4), 0.52);
  [-5, -11].forEach((z, i) => add(B(6, 2.8, 2.8, mat(C.blue, { metal: 0.5 }), 33, 0.3, z), 0.56 + i * 0.04));
  [-22, -26, -30].forEach((z, i) => add(B(6.5, 3.2, 2.8, mat(C.yellow, { metal: 0.4 }), -21, 0.3, z), 0.64 + i * 0.03));
  add(vessel(1.7, 10, mat(C.white, { metal: 0.6, rough: 0.4 }), -34, 2.0, -27, "z"), 0.74);
  add(vessel(1.9, 11, mat("#c9c3b2", { metal: 0.5 }), 34, 2.2, -27, "z"), 0.76);
  add(B(24, 1.2, 2.4, steel, -18, 0.3, -1), 0.78);
  add(pipeRack(-18, -8), 0.8);
  add(pipeRack(-18, -14), 0.82);
  for (let i = 0; i < 4; i++) add(B(12, 3.2, 3.4, mat(C.white, { metal: 0.2 }), -42 + (i % 2) * 14, 0.3, -56 - Math.floor(i / 2) * 6), 0.84 + i * 0.02);
  for (const [x, z] of [
    [-56, -6],
    [56, -6],
    [-52, -62],
    [52, -62],
  ]) {
    add(anchored((g) => {
      g.add(Cy(0.18, 10, mat(C.darkSteel), 0, 0, 0));
      g.add(B(1.6, 0.6, 0.4, mat(C.darkSteel), 0, 10, 0));
      lights.lamp(0, 10.6, 0.3, true, g);
    }, x, 0.3, z), 0.9);
  }

  // Burn pit for the well test.
  const pitG = new THREE.Group();
  pitG.position.set(46, 0.3, -58);
  const berm = new THREE.Mesh(new THREE.TorusGeometry(6, 1.1, 8, 24), mat("#7a6a52", { metal: 0, rough: 1 }));
  berm.rotation.x = Math.PI / 2;
  pitG.add(berm);
  pitG.add(Hc(0.35, 28, steel, -14, 0.6, 4, "x"));
  const flame = new Flame(320, 1.5);
  flame.lean.set(0.5, 0, 0.15);
  pitG.add(flame.object);
  add(pitG, 0.92);

  const trucks = [makeTruck("flat"), makeTruck("box", C.yellow), makeTruck("flat", C.blue)];
  for (const t of trucks) {
    t.rotation.y = Math.PI / 2;
    world.add(t);
  }

  const lRig = label("2,000 hp land rig", "accent");
  lRig.position.set(0, FLOOR + 50, -2);
  const lBop = label("BOP stack", "default");
  lBop.position.set(4.5, 6, 2);
  const lMud = label("Mud tanks & pumps", "default");
  lMud.position.set(24, 6, -9);
  const lPit = label("Burn pit", "default");
  lPit.position.set(46, 4, -58);
  for (const l of [lRig, lBop, lMud, lPit]) {
    root.add(l);
    labels.push(l);
  }

  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(0, FLOOR + 6, 0),
    update(a) {
      const padP = a.p("pad");
      pad.visible = padP > 0;
      pad.scale.y = Math.max(0.01, smooth(padP));
      cellar.visible = padP >= 1;
      conductorTop.visible = a.p("conductor") > 0;
      conductorTop.position.y = 0.2 + 4 * (1 - smooth(a.p("conductor")));
      const move = a.p("movein");
      const down = a.p("rigdown");
      const out = (at: number) => 1 - smooth(seg(down, 0.35 + at * 0.55, 0.42 + at * 0.55));
      for (const { obj, at } of parts) {
        const k = Math.min(easeOutBack(seg(move, at, at + 0.1)), out(at));
        obj.visible = k > 0.001;
        obj.scale.setScalar(Math.max(0.001, k));
      }
      const raised = smooth(a.p("mast")) * (1 - smooth(seg(down, 0, 0.3)));
      pivot.rotation.x = (-Math.PI / 2 + 0.07) * (1 - raised);
      const bopP = a.p("bop");
      bop.visible = bopP > 0 && !a.done("tree");
      bop.position.y = 9 * (1 - smooth(bopP));
      lBop.visible = bop.visible;

      const by = a.stringIn ? 4.5 + a.blockFrac * 32 : 34;
      block.position.y = by;
      drillLine.position.y = by + 1.1;
      drillLine.scale.y = Math.max(0.01, 44 - by - 1.1);
      stand.visible = a.stringIn && raised > 0.98;
      stand.scale.y = Math.max(0.01, by - 2.8);
      stand.rotation.y += (a.rpm / 60) * a.dt * Math.PI * 2;

      const up = move >= 1 && down < 0.4;
      lRig.visible = lMud.visible = lPit.visible = up;

      flame.intensity = a.testFlare;
      flame.update(a.dt);
      lights.update(a.night, a.alarm, a.t);

      const moving = (move > 0 && move < 1) || (down > 0.4 && down < 1);
      trucks.forEach((t, i) => {
        t.visible = moving;
        if (!moving) return;
        const p = move < 1 ? move : 1 - seg(down, 0.4, 1);
        const u = (p * 2.2 + i * 0.3) % 1;
        t.position.set(-1100 + u * 1030, 0.05, -70 + (i - 1) * 3);
      });
      return FLOOR;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Jack-up                                                             */
/* ------------------------------------------------------------------ */

function makeTug() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo(30, 10, 4.5, 0.3), mat("#c4372c", { metal: 0.3 }));
  hull.position.y = -2;
  g.add(hull);
  g.add(B(10, 4, 7, mat(C.white), -2, 2.5, 0));
  g.add(B(6, 3, 6, mat(C.white), -1, 6.5, 0));
  g.add(Cy(0.8, 4, mat(C.dark), -6, 6.5, 0));
  return g;
}

export function makeJackup(): Rig {
  const root = new THREE.Group();
  const world = new THREE.Group();
  const labels: THREE.Object3D[] = [];
  const lights = new RigLights();
  const hullG = new THREE.Group();
  root.add(hullG);

  const s = new THREE.Shape();
  s.moveTo(-34, 14);
  s.lineTo(34, 14);
  s.lineTo(12, 74);
  s.lineTo(-12, 74);
  s.lineTo(-34, 14);
  const hg = new THREE.ExtrudeGeometry(s, { depth: 7.5, bevelEnabled: false });
  hg.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hg, mat("#5f6870", { metal: 0.5, rough: 0.55 }));
  hull.castShadow = hull.receiveShadow = true;
  hullG.add(hull);
  const H = 7.5;
  hullG.add(B(22, 12, 15, mat(C.white, { metal: 0.2 }), 0, H, -60));
  const heli = Cy(11, 0.6, mat("#2f3f33"), 0, H + 12, -62);
  hullG.add(heli);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.35, 6, 40), fresh("#f2c230", { emissive: "#f2c230", ei: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, H + 12.7, -62);
  hullG.add(ring);
  hullG.add(Cy(1.5, 11, mat(C.yellow), -26, H, -40));
  const boom = B(1.2, 1.2, 34, mat(C.yellow), 0, 0, 0);
  boom.position.set(-26, H + 18, -26);
  boom.rotation.x = -0.45;
  hullG.add(boom);
  hullG.add(B(10, 6, 10, mat(C.rigRed), 20, H, -42));

  const legPos: [number, number][] = [
    [-26, -21],
    [26, -21],
    [0, -66],
  ];
  const legs = legPos.map(([x, z]) => {
    const g = new THREE.Group();
    const leg = triLeg(7, 172, 34, mat(C.yellow, { metal: 0.5, rough: 0.5 }), 0.5);
    g.add(leg);
    const can = new THREE.Mesh(new THREE.ConeGeometry(6, 4, 12), mat("#7d6d2a", { metal: 0.4 }));
    can.rotation.x = Math.PI;
    can.position.y = 1.8;
    g.add(can);
    g.position.set(x, 0, z);
    root.add(g);
    return g;
  });

  // Cantilever with the drilling package.
  const cant = new THREE.Group();
  hullG.add(cant);
  const red = mat(C.rigRed, { metal: 0.45, rough: 0.5 });
  cant.add(B(20, 5, 36, red, 0, H, -16));
  cant.add(B(14, 6, 14, mat(C.steel, { metal: 0.6 }), 0, H + 5, 0));
  const floorLocal = H + 11;
  const derrick = lattice(10, 3.2, 48, 12, mat(C.white, { metal: 0.5, rough: 0.45 }), 0.45);
  derrick.position.y = floorLocal;
  cant.add(derrick);
  cant.add(B(4, 2, 4, mat(C.white), 0, floorLocal + 48, 0));
  cant.add(B(6, 3, 4.5, mat(C.white), 8.5, floorLocal, -4));
  lights.beaconAt(10.5, floorLocal + 3.4, -3, cant);
  for (let y = 6; y < 48; y += 6) {
    lights.lamp(-3.5, floorLocal + y, 3.5, false, cant);
    lights.lamp(3.5, floorLocal + y, 3.5, false, cant);
  }
  lights.lamp(0, floorLocal + 50.5, 0, true, cant);
  lights.lamp(-12, H + 6, -20, true, hullG);
  lights.lamp(12, H + 6, -50, true, hullG);
  const block = new THREE.Group();
  block.add(B(2, 2.4, 1.8, mat(C.yellow, { metal: 0.5 }), 0, 0, 0));
  block.add(B(1.5, 3, 1.4, mat(C.orange), 0, -3, 0));
  cant.add(block);
  const standGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 8);
  standGeo.translate(0, 0.5, 0);
  const stand = new THREE.Mesh(standGeo, mat("#7e868e", { metal: 0.8 }));
  stand.position.y = floorLocal;
  cant.add(stand);
  const flame = new Flame(300, 1.4);
  flame.lean.set(0.6, 0, 0.1);
  const boomFlare = new THREE.Group();
  boomFlare.add(B(30, 0.8, 0.8, mat(C.steel), 15, 0, 0));
  flame.object.position.set(30, 0.6, 0);
  boomFlare.add(flame.object);
  boomFlare.position.set(34, H + 4, -18);
  boomFlare.rotation.y = 0.3;
  hullG.add(boomFlare);

  // Conductor from seabed to the cantilever, in world space at the well.
  const conductorGeo = new THREE.CylinderGeometry(0.9, 0.9, 1, 14);
  conductorGeo.translate(0, -0.5, 0);
  const conductor = new THREE.Mesh(conductorGeo, mat(C.darkSteel, { metal: 0.8, rough: 0.4 }));
  world.add(conductor);

  const tug = makeTug();
  const towLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.25, 0.25), mat("#dddddd"));
  world.add(tug, towLine);

  const lRig = label("Jack-up rig", "accent");
  lRig.position.set(0, 80, -40);
  root.add(lRig);
  labels.push(lRig);
  const lCond = label('30" conductor', "default");
  world.add(lCond);
  labels.push(lCond);

  let floorWorld = 0;
  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(0, floorWorld + 6, -6),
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

      cant.position.z = THREE.MathUtils.lerp(-14, 0, smooth(a.p("cantilever")) * (1 - smooth(seg(down, 0, 0.2))));
      floorWorld = hullBottom + floorLocal;

      const by = a.stringIn ? 4.5 + a.blockFrac * 34 : 36;
      block.position.y = floorLocal + by;
      stand.visible = a.stringIn && a.p("cantilever") >= 1;
      stand.scale.y = Math.max(0.01, by - 3);
      stand.rotation.y += (a.rpm / 60) * a.dt * Math.PI * 2;

      const cond = a.p("cantilever");
      conductor.visible = cond > 0.5 && down < 0.2;
      conductor.position.set(0, floorWorld, 0);
      conductor.scale.y = Math.max(0.01, (floorWorld - a.seabedY) * smooth(seg(cond, 0.5, 1)));
      lCond.visible = conductor.visible;
      lCond.position.set(2, (floorWorld + a.seabedY) / 2, 2);

      const towing = (tow > 0 && tow < 1) || (down > 0.55 && down < 1);
      tug.visible = towLine.visible = towing || (started && tow === 0);
      tug.position.set(x + 140, 0, -40);
      tug.rotation.y = 0;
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
  const hullMat = mat("#c9a227", { metal: 0.5, rough: 0.5 });
  const pontMat = mat("#7f2a22", { metal: 0.4, rough: 0.6 });
  for (const sx of [-1, 1]) {
    root.add(B(12, 9, 104, pontMat, sx * 32, 0, 0));
    for (const sz of [-1, 1]) root.add(Cy(6.2, 27, hullMat, sx * 32, 9, sz * 38));
    root.add(Cy(2, 26, hullMat, sx * 32, 9, 0));
  }
  root.add(B(84, 10, 90, mat("#d9d7cf", { metal: 0.3, rough: 0.55 }), 0, 36, 0));
  const deckTop = 46;
  root.add(B(26, 14, 18, mat(C.white, { metal: 0.2 }), -24, deckTop, 30));
  const heli = Cy(12, 0.6, mat("#2f3f33"), -24, deckTop + 14, 32);
  root.add(heli);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.35, 6, 40), fresh("#f2c230", { emissive: "#f2c230", ei: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-24, deckTop + 14.7, 32);
  root.add(ring);
  for (const [x, z] of [
    [34, 36],
    [-34, -36],
  ]) {
    root.add(Cy(1.6, 12, mat(C.yellow), x, deckTop, z));
    const boom = B(1.2, 1.2, 36, mat(C.yellow), 0, 0, 0);
    boom.position.set(x, deckTop + 20, z - Math.sign(z) * 14);
    boom.rotation.x = Math.sign(z) * 0.5;
    root.add(boom);
  }
  root.add(B(20, 6, 24, mat(C.rigRed), 22, deckTop, -18));
  root.add(B(16, 4, 16, mat(C.steel, { metal: 0.6 }), 0, deckTop, 0));
  const floorLocal = deckTop + 4;
  const derrick = lattice(13, 4, 60, 15, mat(C.white, { metal: 0.5 }), 0.5);
  derrick.position.y = floorLocal;
  root.add(derrick);
  root.add(B(5, 2.4, 5, mat(C.white), 0, floorLocal + 60, 0));
  root.add(B(7, 3, 5, mat(C.white), 10, floorLocal, -6));
  lights.beaconAt(12, floorLocal + 3.5, -5, root);
  for (let y = 6; y < 60; y += 6) {
    lights.lamp(-4.5, floorLocal + y, 4.5, false, root);
    lights.lamp(4.5, floorLocal + y, 4.5, false, root);
  }
  lights.lamp(0, floorLocal + 63, 0, true, root);
  lights.lamp(30, deckTop + 2, 30, true, root);
  lights.lamp(-30, deckTop + 2, -30, true, root);
  const block = new THREE.Group();
  block.add(B(2.2, 2.6, 2, mat(C.yellow, { metal: 0.5 }), 0, 0, 0));
  block.add(B(1.6, 3.2, 1.5, mat(C.orange), 0, -3.2, 0));
  root.add(block);
  const standGeo = new THREE.CylinderGeometry(0.24, 0.24, 1, 8);
  standGeo.translate(0, 0.5, 0);
  const stand = new THREE.Mesh(standGeo, mat("#7e868e", { metal: 0.8 }));
  stand.position.y = floorLocal;
  root.add(stand);
  const flame = new Flame(320, 1.5);
  const boomFlare = new THREE.Group();
  boomFlare.add(B(36, 0.9, 0.9, mat(C.steel), 18, 0, 0));
  flame.object.position.set(36, 0.6, 0);
  boomFlare.add(flame.object);
  boomFlare.position.set(42, 40, 20);
  boomFlare.rotation.y = -0.4;
  root.add(boomFlare);

  // Riser and subsea BOP (world space at the well).
  const riserGeo = new THREE.CylinderGeometry(1.1, 1.1, 1, 14);
  riserGeo.translate(0, -0.5, 0);
  const riser = new THREE.Mesh(riserGeo, mat("#c7c9cc", { metal: 0.7, rough: 0.35 }));
  world.add(riser);
  const bop = new THREE.Group();
  bop.add(B(7, 11, 7, mat(C.yellow, { metal: 0.5 }), 0, 0, 0));
  bop.add(B(4.5, 6, 4.5, mat("#b8321f"), 0, 1, 0));
  bop.add(B(5, 3.5, 5, mat(C.yellow), 0, 11, 0));
  world.add(bop);
  const lBop = label("Subsea BOP", "default");
  lBop.position.set(6, 8, 4);
  bop.add(lBop);
  labels.push(lBop);
  const lRiser = label("Marine riser", "default");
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
    fair.push(new THREE.Vector3(col[0], 12, col[1]));
    anchors.push(new THREE.Vector3(Math.cos(a) * 620, 0, Math.sin(a) * 620));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(33 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#d8d2c0" }));
    l.frustumCulled = false;
    lines.push(l);
    world.add(l);
    const anchor = B(6, 3, 6, mat(C.darkSteel), anchors[i].x, 0, anchors[i].z);
    anchor.userData.anchor = true;
    world.add(anchor);
  }

  const tugs = [makeTug(), makeTug()];
  world.add(...tugs);

  const lRig = label("Semi-submersible", "accent");
  lRig.position.set(0, floorLocal + 70, 0);
  root.add(lRig);
  labels.push(lRig);

  let floorWorld = 0;
  return {
    root,
    world,
    labels,
    focus: () => new THREE.Vector3(0, floorWorld + 6, 0),
    update(a) {
      const started = a.stage !== "survey" && a.stage !== "plan";
      const down = a.p("rigdown");
      root.visible = started && down < 1;
      const tow = a.p("tow");
      let x = THREE.MathUtils.lerp(-1200, 0, smooth(tow));
      if (down > 0) x = THREE.MathUtils.lerp(0, 1300, smooth(seg(down, 0.6, 1)));
      const ballast = smooth(a.p("ballast")) * (1 - smooth(seg(down, 0.45, 0.6)));
      const y = THREE.MathUtils.lerp(-7, -25, ballast) + Math.sin(a.t * 0.6) * (0.5 - ballast * 0.35);
      root.position.set(x, y, 0);
      root.rotation.z = Math.sin(a.t * 0.45) * 0.006;
      floorWorld = y + floorLocal;

      for (const o of world.children) if (o.userData.anchor) o.position.y = a.seabedY;
      const moor = a.p("moor") * (1 - smooth(seg(down, 0.2, 0.45)));
      lines.forEach((l, i) => {
        const pos = l.geometry.attributes.position as THREE.BufferAttribute;
        const f = fair[i].clone().add(root.position);
        const an = anchors[i].clone();
        an.y = a.seabedY;
        for (let k = 0; k <= 32; k++) {
          const u = k / 32;
          const p = new THREE.Vector3().lerpVectors(f, an, u);
          p.y = THREE.MathUtils.lerp(f.y, an.y, Math.pow(u, 0.55));
          pos.setXYZ(k, p.x, p.y, p.z);
        }
        pos.needsUpdate = true;
        l.geometry.setDrawRange(0, Math.round(33 * moor));
        l.visible = moor > 0.01 && root.visible;
      });

      const rp = a.p("riser") * (1 - smooth(seg(down, 0, 0.2)));
      bop.visible = rp > 0 && root.visible;
      const bopTop = THREE.MathUtils.lerp(floorWorld - 10, a.seabedY + 14.5, smooth(rp));
      bop.position.set(0, bopTop - 14.5, 0);
      riser.visible = bop.visible;
      riser.position.set(0, floorWorld, 0);
      riser.scale.y = Math.max(0.01, floorWorld - bopTop);
      lRiser.visible = riser.visible && rp >= 1;
      lRiser.position.set(3, (floorWorld + a.seabedY) / 2, 2);

      const by = a.stringIn ? 5 + a.blockFrac * 40 : 42;
      block.position.y = floorLocal + by;
      stand.visible = a.stringIn && rp >= 1;
      stand.scale.y = Math.max(0.01, by - 3.4);
      stand.rotation.y += (a.rpm / 60) * a.dt * Math.PI * 2;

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
  const g = new THREE.Group();
  g.add(B(3.2, 2.4, 9, mat(C.yellow, { metal: 0.4 }), 0, 1.4, -0.5));
  g.add(B(3, 2.6, 2.8, mat(C.white), 0, 1.4, 5));
  g.add(B(2.6, 0.35, 2.6, mat(C.dark), 0, 0.2, -0.5));
  g.add(B(1.6, 1.6, 1.6, mat(C.darkSteel, { metal: 0.8 }), 0, 0.55, -0.5));
  const wheel = mat("#151515", { rough: 0.9, metal: 0 });
  for (const z of [4.5, -3.8]) for (const sx of [-1, 1]) g.add(Hc(1.1, 0.9, wheel, sx * 1.7, 1.1, z, "x", 14));
  return g;
}

function makeSurveyVessel() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo(84, 20, 9, 0.22), mat("#d9542b", { metal: 0.3, rough: 0.5 }));
  hull.position.y = -4;
  hull.castShadow = true;
  g.add(hull);
  g.add(B(26, 7, 16, mat(C.white), 18, 5, 0));
  g.add(B(14, 4, 13, mat(C.white), 20, 12, 0));
  g.add(Cy(0.4, 8, mat(C.dark), 20, 16, 0));
  g.add(B(4, 10, 18, mat(C.steel, { metal: 0.6 }), -36, 5, 0));
  return g;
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
    const l = label("Vibroseis trucks", "accent");
    group.add(l);
    labels.push(l);
    const lg = label("Geophone lines", "default");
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
  const l = label("Seismic vessel · air guns & streamers", "accent");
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
