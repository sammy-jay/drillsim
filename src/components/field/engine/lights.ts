import * as THREE from "three";

/** Lamps lit at the same time. */
const POOL = 6;

type Source = { light: THREE.PointLight; anchor: THREE.Object3D };

/**
 * Every lamp, flare and lightning flash in the scene shares a fixed pool of point lights, handed
 * to the brightest and nearest ones each frame. The number of lights never changes, so showing a
 * rig or a facility does not make the GPU rebuild every material (seconds of freeze), and the
 * shading cost stays the same however many lamps there are.
 */
export class LightPool {
  private sources: Source[] = [];
  private pool: THREE.PointLight[] = [];
  private p = new THREE.Vector3();
  /** Parts of the scene taken out for now (another rig site): their lamps wait for them to come back. */
  private parked = new Set<THREE.Object3D>();

  constructor(private scene: THREE.Scene) {
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.PointLight("#ffffff", 0, 100, 1);
      this.pool.push(l);
      scene.add(l);
    }
  }

  /** Take over the point lights under `root`. Their owners keep setting colour and intensity as before. */
  adopt(root: THREE.Object3D) {
    const found: THREE.PointLight[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.PointLight && !this.pool.includes(o)) found.push(o);
    });
    for (const light of found) {
      const anchor = new THREE.Object3D();
      anchor.position.copy(light.position);
      light.parent!.add(anchor);
      light.removeFromParent();
      this.sources.push({ light, anchor });
    }
  }

  /** Keep the lamps under `root` while it is out of the scene; `release` forgets them for good. */
  park(root: THREE.Object3D) {
    this.parked.add(root);
  }
  release(root: THREE.Object3D) {
    this.parked.delete(root);
  }

  /** World matrices must be up to date. */
  update(focus: THREE.Vector3) {
    const lit: { s: Source; w: number; x: number; y: number; z: number }[] = [];
    this.sources = this.sources.filter((s) => {
      let shown = s.light.intensity > 0.01;
      let top: THREE.Object3D = s.anchor;
      while (top.parent) {
        top = top.parent;
        if (!top.visible) shown = false;
      }
      if (top !== this.scene) return this.parked.has(top);
      if (shown) {
        s.anchor.getWorldPosition(this.p);
        const d = this.p.distanceTo(focus) + 10;
        lit.push({ s, w: s.light.intensity / d, x: this.p.x, y: this.p.y, z: this.p.z });
      }
      return true;
    });
    lit.sort((a, b) => b.w - a.w);
    this.pool.forEach((l, i) => {
      const q = lit[i];
      if (!q) {
        l.intensity = 0;
        return;
      }
      l.position.set(q.x, q.y, q.z);
      l.color.copy(q.s.light.color);
      l.intensity = q.s.light.intensity;
      l.distance = q.s.light.distance;
      l.decay = q.s.light.decay;
    });
  }
}
