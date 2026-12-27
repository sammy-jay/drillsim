import * as THREE from "three";

/*
 * Walking the location at human scale. The scene is voxelised from its real geometry (every
 * stair tread, grating, handrail and pump skid), so the walker climbs what a person can climb
 * and is stopped by what would stop a person. Scene units on the surface are metres.
 */

export const EYE = 1.68;
const RADIUS = 0.27;
/** Highest step taken without noticing (a stair riser is about 0.28 m). */
const STEP = 0.5;
/** Largest drop allowed in one move: there are handrails everywhere a fall is possible. */
const DROP = 0.65;
const HEAD = 1.8;

type Bounds = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };

/** Occupancy grid: columns of cells on the ground plan, each a bitset of height slices. */
export class VoxelGrid {
  readonly cell: number;
  readonly yc: number;
  readonly b: Bounds;
  readonly nx: number;
  readonly nz: number;
  readonly ny: number;
  private words: number;
  private bits: Uint32Array;

  constructor(b: Bounds, cell = 0.3, yc = 0.1) {
    this.b = b;
    this.cell = cell;
    this.yc = yc;
    this.nx = Math.ceil((b.x1 - b.x0) / cell);
    this.nz = Math.ceil((b.z1 - b.z0) / cell);
    this.ny = Math.ceil((b.y1 - b.y0) / yc);
    this.words = Math.ceil(this.ny / 32);
    this.bits = new Uint32Array(this.nx * this.nz * this.words);
  }

  private mark(x: number, y: number, z: number) {
    const ix = Math.floor((x - this.b.x0) / this.cell);
    const iz = Math.floor((z - this.b.z0) / this.cell);
    const iy = Math.floor((y - this.b.y0) / this.yc);
    if (ix < 0 || iz < 0 || iy < 0 || ix >= this.nx || iz >= this.nz || iy >= this.ny) return;
    this.bits[(iz * this.nx + ix) * this.words + (iy >> 5)] |= 1 << (iy & 31);
  }

  private solidAt(ix: number, iz: number, iy: number) {
    return (this.bits[(iz * this.nx + ix) * this.words + (iy >> 5)] >>> (iy & 31)) & 1;
  }

  /** Mark every cell a mesh's triangles pass through. Large triangles are sampled finely. */
  addMesh(mesh: THREE.Mesh | THREE.InstancedMesh) {
    const g = mesh.geometry as THREE.BufferGeometry;
    const pos = g.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const idx = g.index;
    const n = idx ? idx.count : pos.count;
    const mats: THREE.Matrix4[] = [];
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const im = mesh as THREE.InstancedMesh;
      for (let i = 0; i < im.count; i++) {
        const m = new THREE.Matrix4();
        im.getMatrixAt(i, m);
        mats.push(m.premultiply(mesh.matrixWorld));
      }
    } else mats.push(mesh.matrixWorld);
    const step = this.cell * 0.7;
    const a = new THREE.Vector3();
    const bb = new THREE.Vector3();
    const c = new THREE.Vector3();
    const B = this.b;
    for (const m of mats) {
      // Skip meshes that lie wholly outside the grid.
      if (!g.boundingBox) g.computeBoundingBox();
      const box = g.boundingBox!.clone().applyMatrix4(m);
      if (box.max.x < B.x0 || box.min.x > B.x1 || box.max.z < B.z0 || box.min.z > B.z1 || box.max.y < B.y0 || box.min.y > B.y1) continue;
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : t + 1;
        const i2 = idx ? idx.getX(t + 2) : t + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m);
        bb.fromBufferAttribute(pos, i1).applyMatrix4(m);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        const ux = bb.x - a.x;
        const uy = bb.y - a.y;
        const uz = bb.z - a.z;
        const vx = c.x - a.x;
        const vy = c.y - a.y;
        const vz = c.z - a.z;
        // Faces looking down (box bottoms) add nothing a person could stand on or walk into.
        const ny = uz * vx - ux * vz;
        const nl = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
        if (nl > 1e-9 && ny / nl < -0.7) continue;
        // Sample along each edge at its own spacing, so long thin slivers stay cheap.
        const ku = Math.min(900, Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) / step)));
        const kv = Math.min(900, Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) / step)));
        for (let i = 0; i <= ku; i++) {
          const s = i / ku;
          const jm = Math.floor((1 - s) * kv + 1e-6);
          for (let j = 0; j <= jm; j++) {
            const r = j / kv;
            this.mark(a.x + ux * s + vx * r, a.y + uy * s + vy * r, a.z + uz * s + vz * r);
          }
        }
        // The far edge, which the grid above can step past.
        const ke = Math.max(ku, kv);
        for (let i = 0; i <= ke; i++) {
          const s = i / ke;
          this.mark(bb.x + (c.x - bb.x) * s, bb.y + (c.y - bb.y) * s, bb.z + (c.z - bb.z) * s);
        }
      }
    }
  }

  private col(x: number, z: number): [number, number] | null {
    const ix = Math.floor((x - this.b.x0) / this.cell);
    const iz = Math.floor((z - this.b.z0) / this.cell);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return null;
    return [ix, iz];
  }

  /** Top of the highest solid between minY and maxY under (x, z), or null when there is none. */
  floorAt(x: number, z: number, minY: number, maxY: number): number | null {
    const c = this.col(x, z);
    if (!c) return null;
    const lo = Math.max(0, Math.floor((minY - this.b.y0) / this.yc) - 1);
    const hi = Math.min(this.ny - 1, Math.floor((maxY - this.b.y0) / this.yc) - 1);
    for (let iy = hi; iy >= lo; iy--) if (this.solidAt(c[0], c[1], iy)) return this.b.y0 + (iy + 1) * this.yc;
    return null;
  }

  /** Anything solid in the height band [y0, y1] at (x, z)? Outside the grid counts as solid. */
  occupied(x: number, z: number, y0: number, y1: number) {
    const c = this.col(x, z);
    if (!c) return true;
    const lo = Math.max(0, Math.floor((y0 - this.b.y0) / this.yc));
    const hi = Math.min(this.ny - 1, Math.floor((y1 - this.b.y0) / this.yc));
    for (let iy = lo; iy <= hi; iy++) if (this.solidAt(c[0], c[1], iy)) return true;
    return false;
  }
}

/** Voxelise everything visible under the roots, skipping glows, labels and lines. */
export function voxelise(roots: THREE.Object3D[], b: Bounds, skip: (o: THREE.Object3D) => boolean) {
  const grid = new VoxelGrid(b);
  const shown = (o: THREE.Object3D | null) => {
    for (let x = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  };
  for (const r of roots) {
    r.updateMatrixWorld(true);
    r.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || skip(o) || !shown(o)) return;
      const mat = m.material as THREE.Material;
      if (Array.isArray(mat) || mat instanceof THREE.MeshBasicMaterial || mat instanceof THREE.SpriteMaterial) return;
      if ((mat as THREE.Material & { opacity: number }).transparent && (mat as THREE.Material & { opacity: number }).opacity < 0.3) return;
      grid.addMesh(m);
    });
  }
  return grid;
}

export type WalkSpot = { id: string; label: string; x: number; z: number; y?: number; yaw: number; pitch?: number };

/** First-person walker: mouse look under pointer lock, WASD to move, Shift to hurry. */
export class Walker {
  readonly pos = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  private grid: VoxelGrid;
  private keys = new Set<string>();
  private vel = new THREE.Vector2();
  private bob = 0;
  private eyeY = 0;
  /** Seconds walked, for footstep sounds. */
  stride = 0;
  steps = 0;
  private el: HTMLElement;
  private off: () => void;
  /** Mouse look while the pointer is free (drag), for touchpads and when the console is open. */
  private drag: { x: number; y: number } | null = null;

  constructor(grid: VoxelGrid, el: HTMLElement) {
    this.grid = grid;
    this.el = el;
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"].includes(e.code)) {
        this.keys.add(e.code);
        if (e.code.startsWith("Arrow")) e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.keys.clear();
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement === el) this.look(e.movementX, e.movementY);
      else if (this.drag && e.buttons & 1) {
        this.look((e.clientX - this.drag.x) * 1.6, (e.clientY - this.drag.y) * 1.6);
        this.drag = { x: e.clientX, y: e.clientY };
      }
    };
    const pdown = (e: PointerEvent) => {
      if (document.pointerLockElement !== el) this.drag = { x: e.clientX, y: e.clientY };
    };
    const pup = () => (this.drag = null);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("mousemove", move);
    el.addEventListener("pointerdown", pdown);
    window.addEventListener("pointerup", pup);
    this.off = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("mousemove", move);
      el.removeEventListener("pointerdown", pdown);
      window.removeEventListener("pointerup", pup);
    };
  }

  get locked() {
    return document.pointerLockElement === this.el;
  }

  lock() {
    if (!this.locked) {
      try {
        const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
        p?.catch?.(() => {});
      } catch {
        /* Some browsers refuse without a user gesture: drag-to-look still works. */
      }
    }
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  private look(dx: number, dy: number) {
    this.yaw -= dx * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.45, 1.35);
  }

  /** Put the walker at a spot, standing on whatever is there. */
  place(s: WalkSpot) {
    const top = this.grid.floorAt(s.x, s.z, (s.y ?? 0) - 3, (s.y ?? 0) + 2.5);
    this.pos.set(s.x, top ?? s.y ?? 0.3, s.z);
    this.eyeY = this.pos.y;
    this.yaw = s.yaw;
    this.pitch = s.pitch ?? -0.05;
    this.vel.set(0, 0);
  }

  /** Can a person stand at (x, z) coming from feet height y? Returns the new feet height. */
  private standAt(x: number, z: number, y: number): number | null {
    const top = this.grid.floorAt(x, z, y - DROP, y + STEP);
    if (top === null) return null;
    const g = this.grid;
    const hi = top + HEAD;
    if (g.occupied(x, z, top + STEP + 0.05, hi)) return null;
    // Around the body, from the knee up: lower things ahead are steps, which the centre check handles.
    const lo = top + 0.9;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (g.occupied(x + Math.cos(a) * RADIUS, z + Math.sin(a) * RADIUS, lo, hi)) return null;
    }
    return top;
  }

  update(dt: number, enabled: boolean) {
    const k = this.keys;
    const f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const r = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const run = k.has("ShiftLeft") || k.has("ShiftRight");
    const speed = enabled ? (run ? 3.2 : 1.45) : 0;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    // Forward along the view, right at a quarter turn: (cos yaw, −sin yaw).
    let wx = fx * f - fz * r;
    let wz = fz * f + fx * r;
    const len = Math.hypot(wx, wz);
    if (len > 0) {
      wx /= len;
      wz /= len;
    }
    // Ease in and out of a walk.
    const ease = Math.min(1, dt * 9);
    this.vel.x += (wx * speed - this.vel.x) * ease;
    this.vel.y += (wz * speed - this.vel.y) * ease;
    const sx = this.vel.x * dt;
    const sz = this.vel.y * dt;
    const moved = Math.hypot(sx, sz);
    if (moved > 1e-5) {
      const p = this.pos;
      // Move in small steps so a fast walk cannot pass through a handrail.
      const n = Math.ceil(moved / 0.1);
      for (let i = 0; i < n; i++) {
        const dx = sx / n;
        const dz = sz / n;
        let y = this.standAt(p.x + dx, p.z + dz, p.y);
        if (y !== null) p.set(p.x + dx, y, p.z + dz);
        else if ((y = this.standAt(p.x + dx, p.z, p.y)) !== null) p.set(p.x + dx, y, p.z);
        else if ((y = this.standAt(p.x, p.z + dz, p.y)) !== null) p.set(p.x, y, p.z + dz);
        else {
          this.vel.multiplyScalar(0.5);
          break;
        }
      }
      this.stride += moved;
      if (this.stride > (run ? 0.95 : 0.72)) {
        this.stride = 0;
        this.steps++;
      }
    }
    const v = this.vel.length();
    this.bob += dt * (v > 0.2 ? v * 4.2 : 0);
    // Stairs: the eye follows the feet smoothly.
    this.eyeY += (this.pos.y - this.eyeY) * Math.min(1, dt * 12);
  }

  /** Where the eye is this frame, with a little head bob while walking. */
  eye(out: THREE.Vector3) {
    const v = Math.min(1, this.vel.length() / 1.45);
    return out.set(this.pos.x, this.eyeY + EYE + Math.sin(this.bob * 2) * 0.028 * v, this.pos.z);
  }

  look3(out: THREE.Vector3) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  get speed() {
    return this.vel.length();
  }

  dispose() {
    this.off();
    this.unlock();
  }
}
