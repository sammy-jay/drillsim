import * as THREE from "three";
import type { HazardId } from "@/lib/training/hazards";
import { fresh, halo, mat } from "./kit";
import { Build, DARK, ORANGE, RED, RUBBER, STEEL, WHITE, YELLOW } from "./parts";

/*
 * Props for the hazard hunt, placed on the onshore location. Positions are in scene metres:
 * ground level is y = 0.3 (top of the gravel pad) and the drill floor is y = 10.3.
 * x0 is where the rig stands along the row of slots.
 */

const GROUND = 0.3;
const FLOOR = 10.3;

type Placed = { group: THREE.Group; at: THREE.Vector3; r: number };

function anchor(g: THREE.Group, id: HazardId, x: number, y: number, z: number, r: number) {
  const a = new THREE.Object3D();
  a.position.set(x, y, z);
  a.userData.hazard = id;
  a.userData.r = r;
  g.add(a);
  return { group: g, at: new THREE.Vector3(x, y, z), r };
}

function puddle(b: Build, m: THREE.Material, x: number, y: number, z: number, rx: number, rz: number, seed: number) {
  // An irregular flat blob: a disc with a wobbly rim.
  const n = 28;
  const shape = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = 1 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2);
    const px = Math.cos(a) * rx * w;
    const pz = Math.sin(a) * rz * w;
    if (i === 0) shape.moveTo(px, pz);
    else shape.lineTo(px, pz);
  }
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(Math.PI / 2);
  b.geo(m, g, x, y, z);
}

const BUILDERS: Record<HazardId, (x0: number) => Placed> = {
  "mud-spill": (x0) => {
    const b = new Build();
    const mud = mat("#4a3524", { metal: 0.15, rough: 0.06 });
    puddle(b, mud, x0 + 3.1, FLOOR + 0.012, 2.3, 1.2, 0.75, 1);
    puddle(b, mud, x0 + 4.5, FLOOR + 0.012, 2.9, 0.35, 0.22, 4);
    puddle(b, mud, x0 + 1.8, FLOOR + 0.012, 1.7, 0.28, 0.2, 2);
    // The mud bucket left on the floor after breaking out a stand.
    b.cyl(mat("#6f7f86", { metal: 0.5, rough: 0.5 }), 0.42, 0.7, x0 + 2.0, FLOOR, 2.9, 0.48, 18);
    const g = b.done();
    return anchor(g, "mud-spill", x0 + 3.0, FLOOR + 0.3, 2.4, 1.6);
  },
  "gas-bottles": (x0) => {
    const b = new Build();
    const ox = mat("#2a3036", { metal: 0.5, rough: 0.4 });
    const ac = mat("#6a1f22", { metal: 0.45, rough: 0.45 });
    const x = x0 + 12;
    const z = -12.5;
    b.cyl(ox, 0.115, 1.35, x, GROUND, z, 0.115, 16);
    b.ball(WHITE(), 0.115, x, GROUND + 1.35, z, 0.7, 12);
    b.cyl(STEEL(), 0.03, 0.14, x, GROUND + 1.42, z, 0.03, 8);
    // The acetylene bottle leans against it, unchained.
    const g = new THREE.CylinderGeometry(0.15, 0.15, 1.1, 16);
    g.translate(0, 0.55, 0);
    g.rotateZ(-0.24);
    b.geo(ac, g, x + 0.42, GROUND, z + 0.05);
    b.box(mat("#8c7a5a", { metal: 0, rough: 0.9 }), 0.9, 0.1, 0.7, x + 0.2, GROUND, z);
    // Hoses and torch on the ground.
    b.pipe(mat("#2f6b3a", { metal: 0.05, rough: 0.8 }), [[x, GROUND + 1.42, z], [x + 0.3, GROUND + 0.05, z + 0.4], [x + 1.4, GROUND + 0.04, z + 0.9]], 0.02, 6);
    b.pipe(mat("#8a2b22", { metal: 0.05, rough: 0.8 }), [[x + 0.6, GROUND + 1.05, z + 0.05], [x + 0.7, GROUND + 0.05, z + 0.45], [x + 1.4, GROUND + 0.04, z + 0.95]], 0.02, 6);
    const grp = b.done();
    return anchor(grp, "gas-bottles", x + 0.2, GROUND + 0.8, z, 1.3);
  },
  "open-grating": () => {
    const b = new Build();
    const x = 39;
    const z = -3.9;
    const y = GROUND + 2.78;
    b.box(mat("#07090b", { metal: 0, rough: 1 }), 1.0, 0.012, 0.92, x, y, z);
    // The lifted panel, leaning on the handrail.
    const g = new THREE.BoxGeometry(1.0, 0.04, 0.9);
    g.rotateX(1.2);
    b.geo(mat("#70767c", { metal: 0.65, rough: 0.6 }), g, x + 1.4, y + 0.45, z + 0.32);
    const grp = b.done();
    return anchor(grp, "open-grating", x, y + 0.2, z, 1.2);
  },
  cable: (x0) => {
    const b = new Build();
    const y = GROUND + 0.035;
    const pts: [number, number, number][] = [
      [x0 - 24.6, y, 1.0],
      [x0 - 22.4, y, 2.6],
      [x0 - 21, y, 3.7],
      [x0 - 18.8, y, 5.1],
      [x0 - 16.4, y, 7.2],
    ];
    b.pipe(mat("#d2691e", { metal: 0.05, rough: 0.7 }), pts.slice(0, 3), 0.035, 8);
    b.pipe(mat("#d2691e", { metal: 0.05, rough: 0.7 }), pts.slice(3), 0.035, 8);
    // The damaged section: sheath cut back, conductors showing.
    const cu = mat("#c27a3a", { metal: 0.9, rough: 0.3 });
    for (const [dx, dz] of [
      [0, 0],
      [0.05, -0.04],
      [-0.04, 0.05],
    ])
      b.rod(cu, [x0 - 21 + dx, y, 3.7 + dz], [x0 - 18.8 + dx, y, 5.1 + dz], 0.012, 5);
    const grp = b.done();
    const spark = halo("#9fd0ff", 0.35, 0.75);
    spark.position.set(x0 - 19.9, y + 0.05, 4.4);
    grp.add(spark);
    return anchor(grp, "cable", x0 - 19.9, y + 0.2, 4.4, 1.4);
  },
  "no-hardhat": () => {
    const b = new Build();
    b.person(35.4, GROUND, -17.6, Math.PI / 2, ORANGE(), null, "work");
    const grp = b.done();
    return anchor(grp, "no-hardhat", 35.4, GROUND + 1.3, -17.6, 0.9);
  },
  "blocked-escape": (x0) => {
    const b = new Build();
    const wood = mat("#8c7a5a", { metal: 0, rough: 0.9 });
    const sack = mat("#d9d4c4", { metal: 0, rough: 0.95 });
    const x = x0 - 20;
    const z = 3.6;
    b.box(wood, 1.2, 0.14, 1.2, x, GROUND, z);
    b.box(sack, 1.15, 0.95, 1.15, x, GROUND + 0.14, z);
    b.box(wood, 1.2, 0.14, 1.2, x + 0.25, GROUND + 1.09, z - 0.1);
    b.box(mat("#b7ab90", { metal: 0, rough: 0.95 }), 1.1, 0.6, 1.1, x + 0.25, GROUND + 1.23, z - 0.1);
    b.cyl(BLUE_DRUM(), 0.29, 0.88, x + 0.9, GROUND, z + 0.6, 0.29, 18);
    const grp = b.done();
    return anchor(grp, "blocked-escape", x + 0.2, GROUND + 0.9, z, 1.7);
  },
  "dropped-object": (x0) => {
    const b = new Build();
    const steel = mat("#7d858c", { metal: 0.85, rough: 0.35 });
    const x = x0 - 3;
    const y = FLOOR + 1.1 + 0.05;
    const z = 6.4;
    b.box(steel, 0.62, 0.035, 0.05, x, y, z + 0.02);
    b.box(steel, 0.12, 0.04, 0.12, x + 0.33, y, z + 0.02);
    b.box(steel, 0.12, 0.04, 0.12, x - 0.33, y, z + 0.02);
    const grp = b.done();
    return anchor(grp, "dropped-object", x, y, z, 0.9);
  },
  "loose-pipe": (x0) => {
    const b = new Build();
    const pipe = mat("#6f665c", { metal: 0.65, rough: 0.45 });
    const a: [number, number, number] = [x0 + 11.2, GROUND + 0.09, -18.4];
    const c: [number, number, number] = [x0 + 13.2, GROUND + 0.09, -27.6];
    b.rod(pipe, a, c, 0.085, 12);
    b.rod(STEEL(), a, [a[0] + (c[0] - a[0]) * 0.04, a[1], a[2] + (c[2] - a[2]) * 0.04], 0.11, 12);
    const grp = b.done();
    return anchor(grp, "loose-pipe", (a[0] + c[0]) / 2, GROUND + 0.3, (a[2] + c[2]) / 2, 2.4);
  },
  extinguisher: () => {
    const b = new Build();
    const x = 50.8;
    const z = -2.6;
    b.rod(RED(), [x, GROUND, z], [x, GROUND + 1.5, z], 0.04, 8);
    b.box(RED(), 0.45, 0.45, 0.03, x, GROUND + 1.55, z);
    b.box(WHITE(), 0.3, 0.3, 0.035, x, GROUND + 1.63, z);
    // Empty bracket.
    b.box(DARK(), 0.24, 0.05, 0.16, x, GROUND + 0.75, z + 0.1);
    b.box(DARK(), 0.24, 0.05, 0.16, x, GROUND + 1.15, z + 0.1);
    const grp = b.done();
    return anchor(grp, "extinguisher", x, GROUND + 1.0, z, 0.9);
  },
  "oil-leak": () => {
    const b = new Build();
    const oil = mat("#17140f", { metal: 0.35, rough: 0.04 });
    puddle(b, oil, -24.4, GROUND + 0.01, -6.4, 0.9, 0.6, 3);
    puddle(b, oil, -23.2, GROUND + 0.01, -6.0, 0.3, 0.2, 5);
    b.pipe(RUBBER(), [[-24.8, GROUND + 0.9, -7.2], [-24.6, GROUND + 0.35, -6.8], [-24.3, GROUND + 0.05, -6.3]], 0.03, 6);
    const grp = b.done();
    return anchor(grp, "oil-leak", -24.3, GROUND + 0.3, -6.4, 1.4);
  },
  smoking: () => {
    const b = new Build();
    b.person(33.5, GROUND, -1.0, Math.PI / 2 + 0.3, mat("#25476f", { metal: 0, rough: 0.8 }), YELLOW(), "work");
    const grp = b.done();
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), fresh("#ff7a2a", { emissive: "#ff5a10", ei: 4 }));
    // The right hand, raised to the mouth.
    tip.position.set(33.5 + 0.38, GROUND + 1.42, -1.0 - 0.14);
    grp.add(tip);
    const smoke = halo("#d6d6d6", 0.45, 0.35);
    smoke.material.blending = THREE.NormalBlending;
    smoke.position.set(33.5 + 0.36, GROUND + 1.62, -1.1);
    grp.add(smoke);
    return anchor(grp, "smoking", 33.6, GROUND + 1.3, -1.0, 1.0);
  },
};

const BLUE_DRUM = () => mat("#26508a", { metal: 0.4, rough: 0.5 });

/** The props for one hunt, with a marker for each hazard found. */
export class HazardSet {
  readonly group = new THREE.Group();
  private items = new Map<HazardId, Placed>();
  private marks: THREE.Object3D[] = [];

  constructor(ids: HazardId[], x0: number) {
    for (const id of ids) {
      const p = BUILDERS[id](x0);
      this.items.set(id, p);
      this.group.add(p.group);
    }
  }

  /** A green ring and glow over a hazard once it has been flagged. */
  markFound(id: HazardId) {
    const p = this.items.get(id);
    if (!p) return;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.5, p.r * 0.7), 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: "#3ddc84", transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(p.at).setY(p.at.y + p.r * 0.6 + 0.3);
    const glow = halo("#3ddc84", Math.max(1.2, p.r * 1.6), 0.35);
    glow.position.copy(ring.position);
    this.group.add(ring, glow);
    this.marks.push(ring, glow);
  }

  /** Spin the markers. */
  update(t: number) {
    for (const m of this.marks) if (m instanceof THREE.Mesh) m.rotation.z = t * 1.5;
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const m of this.marks) if (m instanceof THREE.Mesh) (m.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
