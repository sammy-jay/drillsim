import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** Ambient occlusion at half resolution that ignores everything see-through. */
class SoftOcclusion extends GTAOPass {
  private hidden: THREE.Object3D[] = [];
  setSize(w: number, h: number) {
    super.setSize(Math.max(2, Math.ceil(w / 2)), Math.max(2, Math.ceil(h / 2)));
  }
  _overrideVisibility() {
    (this as unknown as { scene: THREE.Scene }).scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m) return;
      const flat = o as THREE.Object3D & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
      if (flat.isPoints || flat.isLine || flat.isSprite || o.userData.noAO || (!Array.isArray(m) && (m.transparent || !m.depthWrite))) this.hidden.push(o);
    });
    for (const o of this.hidden) o.visible = false;
  }
  _restoreVisibility() {
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
  }
}

/** Contact shadows, glow around lights, then tone mapping. */
export class Post {
  private composer: EffectComposer;
  private ao: SoftOcclusion;
  private bloom: UnrealBloomPass;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    w: number,
    h: number,
  ) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new SoftOcclusion(scene, camera, w, h);
    this.ao.blendIntensity = 1;
    // Fixed here so the shader built ahead of time is the one used (changing it rebuilds the shader).
    this.ao.updateGtaoMaterial({ samples: 12 });
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.1, 0.35, 1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setSize(w, h);
  }

  private disposed = false;
  private frames = 0;
  private warmRest: (() => void) | null = null;

  /**
   * Builds the shaders the scene needs without blocking the page: a few objects per task, with
   * the GPU compiling in parallel. Resolves once what is on show (and the effect passes) can
   * draw. Hidden things compile after the first frames are up, a batch at a time, so the GPU
   * queue stays short for drawing and showing them later doesn't stall a frame.
   */
  async warm() {
    const nextTask = () => new Promise<void>((r) => setTimeout(r, 0));
    // The material and the kind of draw decide the shader: one object of each is enough.
    const keyOf = (o: THREE.Object3D) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return null;
      const f = o as THREE.Object3D & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isInstancedMesh?: boolean };
      if (!(f.isMesh || f.isPoints || f.isLine || f.isSprite)) return null;
      return (Array.isArray(m) ? m.map((x) => x.id).join(",") : m.id) + (f.isInstancedMesh ? "i" : "");
    };
    const seen = new Set<string>();
    const pick = (shownOnly: boolean) => {
      const out: THREE.Object3D[] = [];
      const visit = (o: THREE.Object3D) => {
        const k = keyOf(o);
        if (k === null || seen.has(k)) return;
        seen.add(k);
        out.push(o);
      };
      if (shownOnly) this.scene.traverseVisible(visit);
      else this.scene.traverse(visit);
      return out;
    };
    const compile = (objects: THREE.Object3D[]) => {
      // A stand-in parent: the objects stay where they are in the scene.
      const batch = new THREE.Group();
      batch.children = objects;
      // Shaders depend on the target they draw into, so prepare them for the composer's buffer.
      const before = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.composer.readBuffer);
      try {
        return this.renderer.compileAsync(batch, this.camera, this.scene).catch(() => {});
      } finally {
        this.renderer.setRenderTarget(before);
      }
    };
    const batches = (objects: THREE.Object3D[]) => {
      const out: THREE.Object3D[][] = [];
      for (let i = 0; i < objects.length; i += 12) out.push(objects.slice(i, i + 12));
      return out;
    };

    // What is on show, all queued at once.
    const shown = pick(true);
    const pending: Promise<unknown>[] = [];
    for (const b of batches(shown)) {
      await nextTask();
      if (this.disposed) return;
      pending.push(compile(b));
    }
    // The effect passes' own materials (blur, composite, occlusion, output) on stand-in quads,
    // so the first frames don't wait on them. The occlusion pass also redraws every object with
    // a normal material, plain and instanced.
    const quad = new THREE.PlaneGeometry(2, 2);
    const stand: THREE.Object3D[] = [];
    const seenMat = new Set<THREE.Material>();
    const take = (v: unknown): void => {
      if (v instanceof THREE.Material) {
        if (seenMat.has(v)) return;
        seenMat.add(v);
        const m = new THREE.Mesh(quad, v);
        m.frustumCulled = false;
        stand.push(m);
        if (!(v instanceof THREE.ShaderMaterial)) {
          const im = new THREE.InstancedMesh(quad, v, 1);
          im.frustumCulled = false;
          stand.push(im);
        }
      } else if (Array.isArray(v)) v.forEach(take);
    };
    for (const pass of [...this.composer.passes, this.composer.copyPass]) for (const v of Object.values(pass)) take(v);
    for (const b of batches(stand)) {
      await nextTask();
      if (this.disposed) return;
      pending.push(compile(b));
    }
    await Promise.all(pending);
    quad.dispose();

    this.warmRest = () => {
      void (async () => {
        for (const b of batches(pick(false))) {
          await nextTask();
          if (this.disposed) return;
          await compile(b);
        }
      })();
    };
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }
  setPixelRatio(r: number) {
    this.composer.setPixelRatio(r);
  }

  /** `dist` is how far the camera is from what it looks at: occlusion scales with it. */
  render(dt: number, o: { bloom: boolean; ao: boolean; dist: number; night: number }) {
    this.ao.enabled = o.ao && o.dist < 900;
    if (this.ao.enabled) {
      this.ao.updateGtaoMaterial({
        radius: THREE.MathUtils.clamp(o.dist * 0.028, 0.5, 7),
        distanceExponent: 1.6,
        thickness: THREE.MathUtils.clamp(o.dist * 0.02, 0.4, 5),
        scale: 1.25,
        samples: 12,
      });
    }
    this.bloom.enabled = o.bloom;
    this.bloom.strength = THREE.MathUtils.lerp(0.04, 0.2, o.night);
    this.bloom.threshold = THREE.MathUtils.lerp(2.2, 1, o.night);
    this.composer.render(dt);
    if (++this.frames === 30 && this.warmRest) {
      this.warmRest();
      this.warmRest = null;
    }
  }

  dispose() {
    this.disposed = true;
    this.ao.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}
