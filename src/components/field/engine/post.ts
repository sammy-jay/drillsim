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
  private output: OutputPass;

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
    this.output = new OutputPass();
    this.composer.addPass(this.output);
    this.setSize(w, h);
  }

  private disposed = false;
  private frames = 0;
  private warmRest: (() => void) | null = null;
  private passesWarm: Promise<void> | null = null;
  private quad = new THREE.PlaneGeometry(2, 2);
  /** Like the passes' own full-screen triangle: no normals, which would change the shader. */
  private flatQuad = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", this.quad.getAttribute("position"));
    g.setAttribute("uv", this.quad.getAttribute("uv"));
    g.setIndex(this.quad.getIndex());
    return g;
  })();
  /** No lights, no fog, no reflections: how the effect passes draw their quads. */
  private empty = new THREE.Scene();

  /**
   * Compile a batch of objects without waiting on the GPU. Shaders depend on what they draw
   * into and on the lights around them, so by default they're prepared for the composer's
   * buffer with the scene's lights; the effect passes draw lone quads, with no lights at all.
   */
  private compile(objects: THREE.Object3D[], o: { alone?: boolean; target?: THREE.WebGLRenderTarget | null } = {}) {
    // A stand-in parent: the objects stay where they are in the scene.
    const batch = new THREE.Group();
    batch.children = objects;
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(o.target === undefined ? this.composer.readBuffer : o.target);
    try {
      return this.renderer.compileAsync(batch, this.camera, o.alone ? this.empty : this.scene).catch(() => {});
    } finally {
      this.renderer.setRenderTarget(before);
    }
  }

  /**
   * Compiles `objects` a batch per task with the GPU working in parallel, plus the extra
   * shaders the same objects need in the shadow pass and the occlusion pass, which
   * compileAsync alone never builds (they would otherwise compile, and stall, on the first
   * frame that draws them). `wait` finishes each batch before queuing the next (checked per
   * batch when it's a function, so a hurry can start part way through).
   */
  private async compileAll(objects: THREE.Object3D[], wait: boolean | (() => boolean)) {
    const nextTask = () => new Promise<void>((r) => setTimeout(r, 0));
    const list = [...objects, ...this.standIns(objects)];
    const pending: Promise<unknown>[] = [];
    for (let i = 0; i < list.length; i += 12) {
      await nextTask();
      if (this.disposed) return;
      const p = this.compile(list.slice(i, i + 12));
      if (typeof wait === "function" ? wait() : wait) await p;
      else pending.push(p);
    }
    await Promise.all(pending);
  }

  /** The kind of mesh, which changes the shader: plain, instanced, instanced with colours. */
  private static kind(o: THREE.Object3D) {
    const im = o as THREE.InstancedMesh;
    return im.isInstancedMesh ? (im.instanceColor ? "ic" : "i") : "";
  }

  /** One object per shader (material and kind of mesh) under `roots`; hidden ones too unless `shownOnly`. */
  private static distinct(roots: THREE.Object3D[], shownOnly: boolean, seen = new Set<string>()) {
    const out: THREE.Object3D[] = [];
    const visit = (o: THREE.Object3D) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      const f = o as THREE.Object3D & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
      if (!(f.isMesh || f.isPoints || f.isLine || f.isSprite)) return;
      const k = (Array.isArray(m) ? m.map((x) => x.id).join(",") : m.id) + Post.kind(o);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(o);
    };
    for (const r of roots) {
      if (shownOnly) r.traverseVisible(visit);
      else r.traverse(visit);
    }
    return out;
  }

  /**
   * Stand-ins that build the shadow and occlusion shaders for `objects`. The shadow pass draws
   * each caster with a depth material carrying that material's side, texture and cut-out; the
   * occlusion pass draws every opaque mesh with one normal material. Their shaders depend on
   * those settings and on the kind of mesh, so one stand-in per combination is enough.
   */
  private standIns(objects: THREE.Object3D[]) {
    const out: THREE.Object3D[] = [];
    const seen = new Set<string>();
    const flip: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
    const make = (kind: string, material: THREE.Material) => {
      let m: THREE.Mesh;
      if (kind) {
        const im = new THREE.InstancedMesh(this.quad, material, 1);
        if (kind === "ic") im.setColorAt(0, new THREE.Color());
        m = im;
      } else m = new THREE.Mesh(this.quad, material);
      m.frustumCulled = false;
      out.push(m);
    };
    for (const o of objects) {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const kind = Post.kind(o);
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const m = mat as THREE.MeshStandardMaterial;
        if (o.castShadow) {
          const side = m.shadowSide ?? flip[m.side];
          const cut = m.alphaTest > 0 || m.alphaToCoverage;
          const disp = Boolean(m.displacementMap && m.displacementScale);
          const key = `d${kind}|${side}|${m.map ? m.map.channel : "-"}|${m.alphaMap ? m.alphaMap.channel : "-"}|${cut}|${disp}`;
          if (!seen.has(key)) {
            seen.add(key);
            const d = new THREE.MeshDepthMaterial({ side, map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest });
            if (disp) {
              d.displacementMap = m.displacementMap;
              d.displacementScale = m.displacementScale;
            }
            make(kind, d);
          }
        }
        if (!m.transparent && m.depthWrite && !o.userData.noAO && !seen.has(`n${kind}`)) {
          seen.add(`n${kind}`);
          make(kind, this.ao.normalMaterial);
        }
      }
    }
    return out;
  }

  /** The effect passes' own materials (blur, composite, occlusion) on stand-in quads; the output pass is apart. */
  private passObjects() {
    const stand: THREE.Object3D[] = [];
    const seenMat = new Set<THREE.Material>([this.output.material]);
    const take = (v: unknown): void => {
      if (v instanceof THREE.Material) {
        if (seenMat.has(v)) return;
        seenMat.add(v);
        // The occlusion pass draws the scene with this one: it's prepared per mesh kind instead.
        if (v === this.ao.normalMaterial) return;
        const m = new THREE.Mesh(this.flatQuad, v);
        m.frustumCulled = false;
        stand.push(m);
      } else if (Array.isArray(v)) v.forEach(take);
    };
    for (const pass of [...this.composer.passes, this.composer.copyPass]) for (const v of Object.values(pass)) take(v);
    return stand;
  }

  /**
   * The output pass picks its shader's colour and tone-mapping settings on the first frame it
   * draws: pick them now, the same way, so the shader compiled ahead is the one it uses.
   */
  private primeOutput() {
    const out = this.output as OutputPass & { _outputColorSpace: string | null; _toneMapping: THREE.ToneMapping | null };
    const r = this.renderer;
    if (out._outputColorSpace === r.outputColorSpace && out._toneMapping === r.toneMapping) return;
    out._outputColorSpace = r.outputColorSpace;
    out._toneMapping = r.toneMapping;
    const defines: Record<string, string> = {};
    if (THREE.ColorManagement.getTransfer(r.outputColorSpace) === THREE.SRGBTransfer) defines.SRGB_TRANSFER = "";
    const tone: Partial<Record<THREE.ToneMapping, string>> = {
      [THREE.LinearToneMapping]: "LINEAR_TONE_MAPPING",
      [THREE.ReinhardToneMapping]: "REINHARD_TONE_MAPPING",
      [THREE.CineonToneMapping]: "CINEON_TONE_MAPPING",
      [THREE.ACESFilmicToneMapping]: "ACES_FILMIC_TONE_MAPPING",
      [THREE.AgXToneMapping]: "AGX_TONE_MAPPING",
      [THREE.NeutralToneMapping]: "NEUTRAL_TONE_MAPPING",
      [THREE.CustomToneMapping]: "CUSTOM_TONE_MAPPING",
    };
    const t = tone[r.toneMapping];
    if (t) defines[t] = "";
    out.material.defines = defines;
    out.material.needsUpdate = true;
  }

  /** Compile `objects` as drawn on their own (no lights, fog or reflections) into `target`, without blocking. */
  compileAlone(objects: THREE.Object3D[], target: THREE.WebGLRenderTarget | null) {
    for (const o of objects) o.frustumCulled = false;
    return this.compile(objects, { alone: true, target });
  }

  /** Start compiling the effect passes now, before there is anything to draw. */
  warmPasses() {
    return (this.passesWarm ??= (async () => {
      this.primeOutput();
      const out = new THREE.Mesh(this.flatQuad, this.output.material);
      out.frustumCulled = false;
      const list = this.passObjects();
      const jobs: Promise<unknown>[] = [this.compile([out], { alone: true, target: null })];
      for (let i = 0; i < list.length; i += 12) {
        await new Promise<void>((r) => setTimeout(r, 0));
        if (this.disposed) return;
        jobs.push(this.compile(list.slice(i, i + 12), { alone: true }));
      }
      await Promise.all(jobs);
    })());
  }

  /**
   * Builds the shaders a part of the scene needs (`root`, hidden parts included) without
   * blocking the page, e.g. a rig site prepared in the background while another is on show.
   * One batch at a time, so the GPU queue stays short for the frames drawn meanwhile, unless
   * `hurry()` says someone is waiting.
   */
  prepare(roots: THREE.Object3D | THREE.Object3D[], hurry: () => boolean = () => false) {
    return this.compileAll(Post.distinct(Array.isArray(roots) ? roots : [roots], false), () => !hurry());
  }

  /**
   * Builds the shaders the scene needs without blocking the page: a few objects per task, with
   * the GPU compiling in parallel. Resolves once what is on show (and the effect passes) can
   * draw. Hidden things compile after the first frames are up, a batch at a time, so the GPU
   * queue stays short for drawing and showing them later doesn't stall a frame.
   */
  async warm() {
    const seen = new Set<string>();
    await Promise.all([this.warmPasses(), this.compileAll(Post.distinct([this.scene], true, seen), false)]);
    this.warmRest = () => {
      void this.compileAll(Post.distinct([this.scene], false, seen), true);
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
    this.quad.dispose();
    this.flatQuad.dispose();
    this.ao.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}
