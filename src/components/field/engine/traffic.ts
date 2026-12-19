import * as THREE from "three";
import { B, C, Cy, halo, hullGeo, mat } from "./kit";

/*
 * Background life around the location: a crew-change helicopter and a platform supply
 * vessel offshore, birds over the savanna onshore. Purely visual, driven by time.
 */

export type TrafficInput = {
  t: number;
  dt: number;
  night: number;
  /** Where the helicopter lands / the supply boat stands by. */
  focus: THREE.Vector3;
  /** Helicopter flights are running. */
  heli: boolean;
  /** Supply vessel on station. */
  psv: boolean;
};

export type Traffic = {
  group: THREE.Group;
  /** World position of the helicopter while it is flying, else null. */
  heliPos: THREE.Vector3 | null;
  update(i: TrafficInput): void;
};

function makeHeli() {
  const g = new THREE.Group();
  const body = mat("#e8e6df", { metal: 0.4, rough: 0.35 });
  const stripe = mat("#d2491f", { metal: 0.3 });
  const glass = mat("#1c2a36", { metal: 0.6, rough: 0.15 });
  const cab = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 12), body);
  cab.scale.set(2.1, 1, 1);
  g.add(cab);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), glass);
  nose.scale.set(1.2, 0.8, 1.05);
  nose.position.set(3.4, 0.35, 0);
  g.add(nose);
  g.add(B(9, 0.7, 0.7, stripe, -7.5, 0.2, 0));
  g.add(B(0.6, 2.6, 0.3, stripe, -11.8, 0.4, 0));
  g.add(B(1.6, 0.25, 4.2, body, -2, -2.6, 0));
  g.add(B(4.8, 0.2, 0.25, mat(C.dark), 0, -2.4, 1.6));
  g.add(B(4.8, 0.2, 0.25, mat(C.dark), 0, -2.4, -1.6));
  const mast = Cy(0.25, 0.9, mat(C.dark), 0, 2, 0);
  g.add(mast);
  const rotor = new THREE.Group();
  const bladeM = mat("#2a2d31", { metal: 0.2 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, 0.6), bladeM);
    b.position.x = 7;
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI) / 2;
    arm.add(b);
    rotor.add(arm);
  }
  rotor.position.y = 3;
  g.add(rotor);
  const tail = new THREE.Group();
  tail.add(B(0.1, 2.6, 0.35, bladeM, 0, -1.3, 0));
  tail.position.set(-11.8, 1, 0.45);
  g.add(tail);
  const beacon = halo("#ff3030", 6, 0);
  beacon.position.set(-2, 2.2, 0);
  g.add(beacon);
  const strobe = halo("#ffffff", 5, 0);
  strobe.position.set(-12, 1.6, 0);
  g.add(strobe);
  g.scale.setScalar(0.9);
  return { g, rotor, tail, beacon, strobe };
}

function makePSV() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo(70, 17, 7, 0.22), mat("#26476b", { metal: 0.35 }));
  hull.position.y = -3.5;
  g.add(hull);
  g.add(B(48, 0.6, 15, mat("#6d6a62"), -10, 3.5, 0));
  g.add(B(14, 7, 15, mat(C.white), 22, 3.5, 0));
  g.add(B(10, 3.5, 13, mat(C.white), 22, 10.5, 0));
  g.add(B(9, 1.2, 13.5, mat("#1c2a36", { metal: 0.6, rough: 0.2 }), 24, 12, 0));
  // Deck cargo: containers and pipe.
  const cols = ["#c4372c", "#2f6e3c", "#d6a12a", "#2c5d8f"];
  for (let i = 0; i < 6; i++) g.add(B(6, 2.6, 2.4, mat(cols[i % 4]), -28 + (i % 3) * 7, 4.1, i < 3 ? -3.5 : 3.5));
  for (let i = 0; i < 4; i++) {
    const p = Cy(0.45, 18, mat(C.steel), 0, 0, 0);
    p.rotation.z = Math.PI / 2;
    p.position.set(-8, 4.6, -1.5 + i * 1);
    g.add(p);
  }
  const mastLamp = halo("#ffe9b8", 10, 0);
  mastLamp.position.set(22, 18, 0);
  g.add(mastLamp);
  return { g, mastLamp };
}

function makeBirds(n: number) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: "#1d1f22", side: THREE.DoubleSide });
  const wings: THREE.Mesh[][] = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group();
    const lg = new THREE.PlaneGeometry(2.2, 0.7);
    lg.rotateX(-Math.PI / 2);
    lg.translate(1.1, 0, 0);
    const rg = lg.clone();
    rg.translate(-2.2, 0, 0);
    const l = new THREE.Mesh(lg, m);
    const r = new THREE.Mesh(rg, m);
    b.add(l, r);
    b.userData.o = { r: 180 + Math.random() * 90, h: 70 + Math.random() * 30, ph: Math.random() * 6.28, s: 0.06 + Math.random() * 0.02, f: 7 + Math.random() * 3 };
    wings.push([l, r]);
    g.add(b);
  }
  return { g, wings };
}

export function makeTraffic(offshore: boolean): Traffic {
  const group = new THREE.Group();
  const heli = makeHeli();
  const psv = makePSV();
  const birds = makeBirds(offshore ? 0 : 11);
  if (offshore) group.add(heli.g, psv.g);
  else group.add(birds.g);
  heli.g.visible = false;
  psv.g.visible = false;
  const from = new THREE.Vector3(-2600, 260, -1800);
  const to = new THREE.Vector3(2400, 260, -2200);
  const tmp = new THREE.Vector3();
  const look = new THREE.Vector3();
  let heliK = 0;

  const traffic: Traffic = {
    group,
    heliPos: null,
    update(i) {
      const { t, dt, night } = i;
      if (offshore) {
        // Helicopter: a 70 s cycle of inbound, hover over the deck, outbound and a gap.
        heliK = THREE.MathUtils.clamp(heliK + (i.heli ? dt : -dt) * 0.2, 0, 1);
        const u = (t % 70) / 70;
        const pad = tmp.copy(i.focus).add(new THREE.Vector3(70, 42, 55));
        let pos: THREE.Vector3 | null = null;
        let dir = new THREE.Vector3(1, 0, 0);
        if (heliK > 0 && u < 0.78) {
          if (u < 0.32) {
            const k = THREE.MathUtils.smoothstep(u / 0.32, 0, 1);
            pos = from.clone().lerp(pad, k);
            pos.y += Math.sin(k * Math.PI) * 60;
            dir = pad.clone().sub(from).setY(0).normalize();
          } else if (u < 0.48) {
            pos = pad.clone();
            pos.y += Math.sin(t * 1.3) * 0.6;
            dir.set(Math.cos(t * 0.15), 0, Math.sin(t * 0.15));
          } else {
            const k = THREE.MathUtils.smoothstep((u - 0.48) / 0.3, 0, 1);
            pos = pad.clone().lerp(to, k);
            pos.y += Math.sin(k * Math.PI) * 60;
            dir = to.clone().sub(pad).setY(0).normalize();
          }
        }
        heli.g.visible = pos !== null;
        traffic.heliPos = pos;
        if (pos) {
          heli.g.position.copy(pos);
          look.copy(pos).add(dir);
          heli.g.lookAt(look);
          heli.g.rotateY(-Math.PI / 2);
          heli.g.rotateZ(u < 0.32 || u > 0.48 ? -0.12 : 0);
          heli.rotor.rotation.y += dt * 28;
          heli.tail.rotation.z += dt * 60;
          const blink = Math.sin(t * 6) > 0.7 ? 1 : 0;
          heli.beacon.material.opacity = blink * (0.4 + night * 0.6);
          heli.strobe.material.opacity = Math.sin(t * 9 + 1) > 0.92 ? 0.9 : 0;
        }
        // Supply vessel: stands off the rig, rolling gently in the swell.
        psv.g.visible = i.psv;
        if (i.psv) {
          psv.g.position.set(i.focus.x + 120, Math.sin(t * 0.7) * 0.5, i.focus.z + 95);
          psv.g.rotation.set(Math.sin(t * 0.55) * 0.025, -0.6 + Math.sin(t * 0.05) * 0.04, Math.sin(t * 0.8) * 0.02);
          psv.mastLamp.material.opacity = night * 0.9;
        }
      } else {
        birds.g.visible = night < 0.5;
        birds.g.children.forEach((b, k) => {
          const o = b.userData.o as { r: number; h: number; ph: number; s: number; f: number };
          const a = t * o.s + o.ph;
          b.position.set(Math.cos(a) * o.r - 80, o.h + Math.sin(t * 0.3 + k) * 6, Math.sin(a) * o.r * 0.7 - 260);
          b.rotation.y = -a;
          const flap = Math.sin(t * o.f + k) * 0.6;
          birds.wings[k][0].rotation.z = flap;
          birds.wings[k][1].rotation.z = -flap;
        });
      }
    },
  };
  return traffic;
}
