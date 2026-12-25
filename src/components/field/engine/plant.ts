import * as THREE from "three";
import { mat } from "./kit";
import { BLUE, Build, CHROME, DARK, GRATE, ORANGE, RED, RUBBER, STEEL, WHITE, YELLOW } from "./parts";

/*
 * Service equipment around the rig: solids control, mud mixing, cementing, casing and fishing.
 * Each builder draws at (x, y, z) with its base on y.
 */

const SKID = () => mat("#44494f", { metal: 0.55, rough: 0.6 });

/** A hydrocyclone cone: wide top, narrow underflow tip. */
function cone(b: Build, m: THREE.Material, r: number, h: number, x: number, y: number, z: number) {
  b.lathe(m, [[0.02, 0], [r * 0.22, 0], [r, h * 0.82], [r, h], [0.02, h]], x, y, z, 18);
  b.cyl(DARK(), r * 0.5, 0.12, x, y - 0.12, z, r * 0.3, 10);
}

/** Desander, desilter and mud-cleaner screen on one skid, about 5 m long in x. */
export function hydrocyclones(b: Build, x: number, y: number, z: number) {
  const paint = mat("#c8862a", { metal: 0.35, rough: 0.5 });
  b.box(SKID(), 5.4, 0.3, 2.6, x, y, z);
  for (const sx of [-2.5, 2.5]) for (const sz of [-1.1, 1.1]) b.box(DARK(), 0.16, 2.2, 0.16, x + sx, y + 0.3, z + sz);
  // Fine screen under the cones (the mud cleaner).
  const deck = new THREE.BoxGeometry(4.6, 0.4, 2);
  deck.rotateZ(-0.06);
  b.geo(paint, deck, x, y + 1.6, z);
  b.geo(GRATE(), new THREE.BoxGeometry(4.4, 0.05, 1.8).rotateZ(-0.06), x, y + 1.83, z);
  b.box(DARK(), 5.2, 0.12, 2.4, x, y + 2.5, z);
  // Two desander cones and a row of eight desilter cones on their feed manifolds.
  for (const k of [-1.9, -0.9]) cone(b, paint, 0.42, 1.5, x + k, y + 2.65, z + 0.2);
  b.hcyl(STEEL(), 0.16, 1.6, x - 1.4, y + 4.1, z + 0.2, "x", 12);
  for (let i = 0; i < 8; i++) cone(b, mat("#d9d4c6", { metal: 0.3 }), 0.17, 0.95, x + 0.15 + (i % 4) * 0.55, y + 2.65, z - 0.45 + Math.floor(i / 4) * 0.9);
  for (const sz of [-0.45, 0.45]) b.hcyl(STEEL(), 0.1, 2.3, x + 0.97, y + 3.7, z + sz, "x", 10);
  b.hcyl(STEEL(), 0.12, 1.2, x - 0.4, y + 3.7, z, "z", 10);
  // Centrifugal feed pumps at the base.
  for (const k of [-1.4, 1.4]) {
    b.hcyl(BLUE(), 0.32, 0.9, x + k, y + 0.75, z + 1.6, "x", 14);
    b.hcyl(mat("#4a5a66"), 0.3, 0.9, x + k + 0.9, y + 0.75, z + 1.6, "x", 14);
    b.pipe(STEEL(), [[x + k - 0.4, y + 0.75, z + 1.6], [x + k - 0.4, y + 2.5, z + 1.3]], 0.08);
  }
  b.box(SKID(), 4.2, 0.2, 0.9, x, y, z + 1.6);
  b.rail([[x - 2.6, y + 2.62, z + 1.2], [x + 2.6, y + 2.62, z + 1.2]], 0.9);
}

/** Decanter centrifuge on a stand. */
export function centrifuge(b: Build, x: number, y: number, z: number) {
  const body = mat("#d7d9d4", { metal: 0.45, rough: 0.35 });
  b.box(SKID(), 4.4, 0.25, 2.2, x, y, z);
  for (const sx of [-1.8, 1.8]) for (const sz of [-0.8, 0.8]) b.box(DARK(), 0.18, 1.6, 0.18, x + sx, y + 0.25, z + sz);
  b.box(DARK(), 4.2, 0.18, 1.9, x, y + 1.85, z);
  // Bowl cover: cylinder with a conical beach end, drive motor and belt guard.
  b.hcyl(body, 0.55, 2.4, x - 0.3, y + 2.6, z, "x", 22);
  const beach = new THREE.CylinderGeometry(0.28, 0.55, 0.9, 22);
  beach.rotateZ(Math.PI / 2);
  b.geo(body, beach, x - 1.95, y + 2.6, z);
  b.hcyl(mat("#4a5a66"), 0.42, 1, x + 1.6, y + 2.45, z + 0.1, "x", 18);
  b.box(YELLOW(), 0.3, 1.1, 1.3, x + 1.05, y + 2.05, z);
  for (const k of [-1, 0, 1]) b.torus(DARK(), 0.57, 0.04, x - 0.3 + k * 0.8, y + 2.6, z, "x", 22);
  // Solids chute down to a bin, liquid return line.
  b.box(STEEL(), 0.7, 1.4, 0.8, x - 1.95, y + 0.55, z);
  b.pipe(STEEL(), [[x + 0.7, y + 2.1, z - 0.55], [x + 0.7, y + 1.2, z - 1.4], [x - 1.5, y + 1.2, z - 1.4]], 0.1);
  b.box(mat("#2f6b4f", { metal: 0.3 }), 1.4, 0.8, 1.3, x - 1.95, y, z - 1.8);
}

/** Open-top cuttings skip with lifting lugs. */
export function cuttingsBin(b: Build, x: number, y: number, z: number, m: THREE.Material = mat("#e0a52c", { metal: 0.3, rough: 0.6 })) {
  const g = new THREE.CylinderGeometry(1.25, 0.9, 1.4, 4, 1, true);
  g.rotateY(Math.PI / 4);
  g.scale(1.4, 1, 1);
  b.geo(m, g, x, y + 0.7, z);
  b.box(m, 2.4, 0.12, 1.7, x, y, z);
  b.geo(mat("#5b4630", { metal: 0, rough: 0.9 }), new THREE.BoxGeometry(2.3, 0.1, 1.6), x, y + 1.15, z);
  for (const s of [-1, 1]) b.box(DARK(), 0.18, 0.3, 0.12, x + s * 1.2, y + 1.15, z);
}

/** Mixing hopper with venturi, sack table and shear pump. */
export function hopper(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 4.6, 0.25, 2.6, x, y, z);
  b.lathe(STEEL(), [[0.1, 0], [0.18, 0], [0.75, 0.75], [0.8, 0.9], [0.1, 0.9]], x - 1, y + 1.1, z, 20);
  b.cyl(STEEL(), 0.12, 0.9, x - 1, y + 0.25, z, 0.12, 10);
  b.hcyl(STEEL(), 0.16, 2.2, x - 0.1, y + 0.55, z, "x", 12);
  b.box(mat("#8c7a5a", { metal: 0, rough: 0.9 }), 1.4, 0.08, 1.1, x - 1, y + 1.95, z - 1.1);
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.5, 0.5]) b.box(DARK(), 0.08, 1.7, 0.08, x - 1 + sx, y + 0.25, z - 1.1 + sz);
  // Shear pump.
  b.hcyl(BLUE(), 0.35, 0.8, x + 1.2, y + 0.75, z + 0.4, "x", 16);
  b.hcyl(mat("#4a5a66"), 0.33, 1, x + 2, y + 0.75, z + 0.4, "x", 16);
  // Dust hood.
  b.box(mat("#c9ccc9", { metal: 0.4 }), 1.8, 0.1, 1.6, x - 1, y + 3, z);
  for (const sx of [-0.85, 0.85]) b.box(DARK(), 0.08, 2.8, 0.08, x - 1 + sx, y + 0.25, z + 0.75);
  b.pipe(STEEL(), [[x - 1, y + 3.1, z], [x - 1, y + 3.6, z], [x + 1.4, y + 3.6, z]], 0.12);
  b.person(x - 1.4, y + 0.25, z + 1.1, Math.PI, ORANGE(), WHITE(), "work");
}

/** Pallets of sacked products. */
export function pallets(b: Build, x: number, y: number, z: number, n = 4, cols = ["#d9d4c4", "#b7ab90", "#cfc3a3", "#9d927a"]) {
  for (let i = 0; i < n; i++) {
    const px = x + (i % 2) * 1.5;
    const pz = z - Math.floor(i / 2) * 1.5;
    b.box(mat("#8c7a5a", { metal: 0, rough: 0.9 }), 1.25, 0.15, 1.25, px, y, pz);
    for (let k = 0; k < 3; k++) b.box(mat(cols[(i + k) % cols.length], { metal: 0, rough: 0.95 }), 1.15, 0.28, 1.15, px, y + 0.15 + k * 0.3, pz);
  }
}

/** Upright pressurised bulk tank on legs (barite, bentonite or cement). */
export function bulkTank(b: Build, x: number, y: number, z: number, h = 6, r = 1.3, m: THREE.Material = mat("#dcdcd4", { metal: 0.35, rough: 0.45 })) {
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    b.rod(DARK(), [x + Math.cos(a) * r * 0.95, y, z + Math.sin(a) * r * 0.95], [x + Math.cos(a) * r * 0.9, y + 2.2, z + Math.sin(a) * r * 0.9], 0.09, 6);
  }
  b.lathe(m, [[0.2, 0], [0.25, 0], [r, 1.1], [r, h - 0.4], [r * 0.6, h], [0.2, h]], x, y + 1.2, z, 28);
  b.cyl(STEEL(), 0.16, 0.6, x, y + 0.6, z, 0.16, 10);
  b.ladder(x, y + 0.3, z + r + 0.1, h + 0.6, 1);
  b.cyl(GRATE(), r * 0.7, 0.08, x, y + h + 1.2, z, r * 0.7, 18);
  b.pipe(STEEL(), [[x + 0.3, y + h + 1.2, z], [x + 0.3, y + h + 1.8, z], [x + r + 0.5, y + h + 1.8, z]], 0.07);
}

/** Tall, narrow trip tank with a sight-glass and its own pump. */
export function tripTank(b: Build, x: number, y: number, z: number) {
  const m = mat("#3f6f8d", { metal: 0.4, rough: 0.5 });
  b.box(SKID(), 2.6, 0.25, 2.2, x, y, z);
  b.box(m, 1.5, 4.4, 1.5, x - 0.3, y + 0.25, z);
  for (let k = 1; k < 4; k++) b.box(DARK(), 1.56, 0.08, 1.56, x - 0.3, y + 0.25 + k * 1.1, z);
  b.box(mat("#e8f2ff", { metal: 0.1, rough: 0.1 }), 0.1, 3.6, 0.18, x - 0.3, y + 0.6, z + 0.8);
  for (let k = 0; k < 8; k++) b.box(WHITE(), 0.14, 0.03, 0.2, x - 0.3, y + 0.7 + k * 0.45, z + 0.82);
  b.hcyl(BLUE(), 0.25, 0.6, x + 0.85, y + 0.6, z, "x", 12);
  b.pipe(STEEL(), [[x + 0.85, y + 0.85, z], [x + 0.85, y + 4.9, z], [x - 0.3, y + 4.9, z]], 0.08);
  b.ladder(x - 1.15, y + 0.25, z, 4.4, -1);
}

/** Twin-pump cementing skid with recirculating mixer, densitometer and control cab. */
export function cementUnit(b: Build, x: number, y: number, z: number) {
  const red = mat("#b23a2a", { metal: 0.4, rough: 0.45 });
  b.box(SKID(), 9, 0.35, 3, x, y, z);
  // Two triplex pumps and engines.
  for (const k of [-0.75, 0.75]) {
    b.box(red, 2, 1.2, 1.2, x - 2.6, y + 0.35, z + k);
    for (const p of [-0.35, 0, 0.35]) b.hcyl(CHROME(), 0.12, 0.9, x - 3.9, y + 0.9, z + k + p * 0.6, "x", 10);
    b.box(STEEL(), 0.5, 1, 1.1, x - 4.4, y + 0.35, z + k);
  }
  b.cabin(mat("#d7d9d4", { metal: 0.3 }), 3.2, 1.9, 2.6, x + 1, y + 0.35, z, {});
  b.hcyl(DARK(), 0.25, 0.8, x + 1.5, y + 2.6, z - 0.6, "x", 10);
  // Mixing tub, recirc line and densitometer.
  b.cyl(STEEL(), 0.9, 1.1, x + 3.6, y + 0.35, z, 0.95, 20);
  b.cyl(mat("#8b8b86", { metal: 0, rough: 0.9 }), 0.85, 0.05, x + 3.6, y + 1.42, z, 0.85, 20);
  b.pipe(STEEL(), [[x + 3.6, y + 1.5, z + 0.5], [x + 3.6, y + 2.1, z + 0.5], [x + 2.6, y + 2.1, z + 1.2], [x - 1, y + 0.6, z + 1.2]], 0.08);
  b.box(YELLOW(), 0.4, 0.4, 0.4, x + 2.6, y + 1.9, z + 1.2);
  // Control cab.
  b.cabin(WHITE(), 1.6, 2, 2.2, x - 0.6, y + 0.35, z, { windows: mat("#25333d", { metal: 0.5, rough: 0.15 }) });
  // Discharge iron and chiksans toward the rig.
  b.pipe(STEEL(), [[x - 4.6, y + 0.9, z], [x - 5.2, y + 0.4, z], [x - 7, y + 0.4, z]], 0.09);
}

/** Batch mixer: two agitated tubs with paddles. */
export function batchMixer(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 5.4, 0.3, 2.6, x, y, z);
  for (const k of [-1.3, 1.3]) {
    b.cyl(mat("#d7d9d4", { metal: 0.4 }), 1.1, 1.8, x + k, y + 0.3, z, 1.1, 22);
    b.cyl(mat("#9a948a", { metal: 0, rough: 0.9 }), 1.05, 0.05, x + k, y + 1.95, z, 1.05, 22);
    b.box(DARK(), 2.3, 0.12, 0.25, x + k, y + 2.1, z);
    b.cyl(mat("#4a5a66"), 0.25, 0.6, x + k, y + 2.22, z, 0.25, 12);
  }
  b.hcyl(STEEL(), 0.09, 3.6, x, y + 0.6, z + 1.15, "x", 10);
}

/** Hydraulic power unit and casing tong on a skid, with hoses. */
export function casingTong(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 3.6, 0.25, 2, x, y, z);
  b.box(mat("#d8601c", { metal: 0.35, rough: 0.5 }), 2, 1.4, 1.6, x - 0.6, y + 0.25, z);
  b.box(DARK(), 0.6, 1.1, 1.4, x + 0.9, y + 0.25, z);
  b.cyl(STEEL(), 0.12, 0.8, x - 1.2, y + 1.65, z - 0.4, 0.12, 8);
  // The tong itself: open throat jaw on a stand.
  const tong = mat("#e3ab1c", { metal: 0.4, rough: 0.45 });
  b.box(DARK(), 1.4, 0.8, 1.3, x + 2.5, y, z);
  b.cyl(tong, 0.75, 0.55, x + 2.5, y + 0.8, z, 0.75, 22);
  b.box(tong, 1.2, 0.55, 0.9, x + 3.1, y + 0.8, z);
  b.cyl(RUBBER(), 0.28, 0.6, x + 2.3, y + 0.78, z, 0.28, 14);
  for (const k of [-0.2, 0.2]) b.pipe(RUBBER(), [[x + 0.9, y + 1, z + k], [x + 1.5, y + 0.4, z + k], [x + 2.2, y + 1, z + k]], 0.05, 6);
}

/** Crates of centralizers and float equipment. */
export function floatCrates(b: Build, x: number, y: number, z: number) {
  const wood = mat("#9a7b52", { metal: 0, rough: 0.9 });
  for (let i = 0; i < 3; i++) {
    b.box(wood, 2, 1, 1.4, x + i * 2.3, y, z);
    for (const sx of [-0.8, 0, 0.8]) b.box(mat("#7d623f", { metal: 0, rough: 0.9 }), 0.12, 1.02, 1.42, x + i * 2.3 + sx, y, z);
  }
  // Bow-spring centralizers on top.
  for (let i = 0; i < 3; i++) {
    const cx = x + i * 0.75 - 0.2;
    b.torus(STEEL(), 0.32, 0.05, cx, y + 1.35, z - 1.6, "x", 16);
    b.torus(STEEL(), 0.32, 0.05, cx + 0.5, y + 1.35, z - 1.6, "x", 16);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.rod(STEEL(), [cx, y + 1.35 + Math.sin(a) * 0.32, z - 1.6 + Math.cos(a) * 0.32], [cx + 0.5, y + 1.35 + Math.sin(a) * 0.32, z - 1.6 + Math.cos(a) * 0.32], 0.02, 4);
    }
  }
  for (let i = 0; i < 3; i++) b.box(mat("#8c7a5a", { metal: 0, rough: 0.9 }), 1.2, 0.12, 1.2, x + i * 0.75 - 0.05, y, z - 1.6);
  // Float shoe and collar standing on the ground.
  b.cyl(mat("#6f7f74", { metal: 0.55 }), 0.24, 0.8, x + 5.2, y, z - 1.6, 0.24, 16);
  b.ball(mat("#b8b8ae", { metal: 0, rough: 0.9 }), 0.24, x + 5.2, y, z - 1.6, 0.6, 14);
  b.cyl(mat("#6f7f74", { metal: 0.55 }), 0.24, 0.9, x + 5.9, y, z - 1.6, 0.24, 16);
}

/** Positions (local x) of the tools on the fishing rack, for anchors and labels. */
export const FISH_TOOLS: { id: string; name: string; x: number }[] = [
  { id: "overshot", name: "Overshot", x: -3.2 },
  { id: "spear", name: "Spear", x: -2.1 },
  { id: "jars", name: "Jars", x: -1.0 },
  { id: "basket", name: "Junk basket", x: 0.1 },
  { id: "mill", name: "Junk mill", x: 1.2 },
  { id: "magnet", name: "Magnet", x: 2.3 },
  { id: "washover", name: "Washover pipe", x: 3.4 },
];

/** Fishing tool basket: a cradle with each tool lying across it (along z). */
export function fishingRack(b: Build, x: number, y: number, z: number) {
  const frame = mat("#2f6b9a", { metal: 0.4, rough: 0.5 });
  b.box(frame, 8.4, 0.2, 3.4, x, y, z);
  for (const sx of [-4.1, 4.1]) for (const sz of [-1.6, 1.6]) b.box(frame, 0.15, 1.2, 0.15, x + sx, y + 0.2, z + sz);
  for (const sz of [-1, 1]) b.box(DARK(), 8.2, 0.2, 0.3, x, y + 0.6, z + sz);
  const ty = y + 0.95;
  const tool = (m: THREE.Material, r: number, len: number, tx: number) => b.hcyl(m, r, len, x + tx, ty, z, "z", 16);
  const blue = mat("#3b6fb0", { metal: 0.5, rough: 0.4 });
  const green = mat("#3c7a4a", { metal: 0.5, rough: 0.4 });
  // Overshot: bowl and top sub.
  tool(blue, 0.32, 1.6, -3.2);
  b.hcyl(STEEL(), 0.2, 1.2, x - 3.2, ty, z - 1.3, "z", 14);
  // Spear: mandrel with grapple.
  tool(STEEL(), 0.14, 2.4, -2.1);
  b.hcyl(mat("#b89a3a", { metal: 0.6 }), 0.2, 0.5, x - 2.1, ty, z + 0.6, "z", 14);
  // Jars: long chrome mandrel.
  tool(CHROME(), 0.17, 3, -1);
  b.hcyl(DARK(), 0.21, 0.8, x - 1, ty, z - 0.6, "z", 14);
  // Junk basket.
  tool(green, 0.3, 1.8, 0.1);
  b.hcyl(STEEL(), 0.24, 0.3, x + 0.1, ty, z + 1, "z", 14);
  // Junk mill: flat carbide face.
  tool(STEEL(), 0.17, 1, 1.2);
  b.hcyl(mat("#4b4f52", { metal: 0.9, rough: 0.7 }), 0.3, 0.4, x + 1.2, ty, z + 0.7, "z", 18);
  // Magnet.
  tool(RED(), 0.27, 1.4, 2.3);
  // Washover pipe with rotary shoe.
  tool(mat("#6f7f74", { metal: 0.55 }), 0.36, 3.2, 3.4);
  b.hcyl(mat("#4b4f52", { metal: 0.9, rough: 0.7 }), 0.38, 0.3, x + 3.4, ty, z + 1.7, "z", 18);
}

/** Small gas trap motor on the possum belly with the sample line out. */
export function gasTrap(b: Build, x: number, y: number, z: number) {
  b.cyl(STEEL(), 0.2, 0.7, x, y, z, 0.2, 12);
  b.cyl(mat("#4a5a66"), 0.16, 0.35, x, y + 0.7, z, 0.16, 12);
  b.box(YELLOW(), 0.3, 0.2, 0.3, x + 0.3, y + 0.35, z);
}

/** Firewater tank and pump house. */
export function firewater(b: Build, x: number, y: number, z: number) {
  const red = mat("#b23a2a", { metal: 0.35, rough: 0.5 });
  b.cyl(red, 3.4, 6, x, y, z, 3.4, 36);
  b.cyl(mat("#8f2d22", { metal: 0.35 }), 3.5, 0.3, x, y + 6, z, 3, 36);
  b.ladder(x, y, z + 3.5, 6.3, 1);
  b.cabin(WHITE(), 5, 2.8, 3.2, x + 7, y, z, { door: true });
  b.hcyl(red, 0.18, 4, x + 4, y + 0.6, z - 1, "x", 10);
  for (const k of [-1, 1]) b.cyl(red, 0.18, 1, x + 11 + k * 2, y, z + 3, 0.12, 10);
}

/** Small skids for the EPF: chemical injection and LACT metering. */
export function chemSkid(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 4.6, 0.25, 2.2, x, y, z);
  const totes = mat("#e6e4dc", { metal: 0.1, rough: 0.6 });
  for (let i = 0; i < 3; i++) {
    b.box(totes, 1, 1.1, 1, x - 1.5 + i * 1.2, y + 0.25, z - 0.45);
    b.box(DARK(), 1.02, 0.08, 1.02, x - 1.5 + i * 1.2, y + 1.35, z - 0.45);
  }
  for (let i = 0; i < 4; i++) {
    b.box(BLUE(), 0.45, 0.4, 0.4, x - 1.6 + i * 1.05, y + 0.25, z + 0.65);
    b.cyl(STEEL(), 0.05, 0.8, x - 1.6 + i * 1.05, y + 0.65, z + 0.65, 0.05, 6);
  }
  b.box(mat("#c9ccc9"), 4.8, 0.1, 2.4, x, y + 2.6, z);
  for (const sx of [-2.3, 2.3]) b.box(DARK(), 0.1, 2.35, 0.1, x + sx, y + 0.25, z + 1.1);
}

export function lact(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 7, 0.25, 2.4, x, y, z);
  b.hcyl(STEEL(), 0.2, 6.4, x, y + 0.9, z, "x", 14);
  b.box(mat("#2d6f8f", { metal: 0.45 }), 1.1, 1.1, 0.9, x - 1.2, y + 0.4, z);
  b.vessel(WHITE(), 0.35, 1.2, x + 1.4, y + 1.4, z + 0.6, "x", false);
  b.valve(x + 2.5, y + 0.9, z, 0.17, "x", RED());
  b.valve(x - 2.6, y + 0.9, z, 0.17, "x", RED());
  b.cabin(WHITE(), 1.4, 1.8, 1.2, x + 2.8, y + 0.25, z - 1.6, {});
}

/** Test separator: a smaller horizontal vessel with meter runs on each outlet. */
export function testSeparator(b: Build, x: number, y: number, z: number) {
  b.box(SKID(), 10, 0.3, 3.6, x, y, z);
  b.vessel(mat("#e9e5d8", { metal: 0.3 }), 1.1, 7, x, y + 2.1, z, "x");
  for (const k of [-0.9, 0, 0.9]) {
    b.hcyl(STEEL(), 0.1, 3, x + 3.3, y + 0.8, z + k, "x", 10);
    b.box(BLUE(), 0.4, 0.4, 0.4, x + 3.3, y + 0.6, z + k);
  }
  b.pipe(STEEL(), [[x + 2.2, y + 3.2, z], [x + 2.2, y + 3.9, z], [x + 4.6, y + 3.9, z], [x + 4.6, y + 0.8, z - 0.9]], 0.1);
}
