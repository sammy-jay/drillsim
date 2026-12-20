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
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.1, 0.35, 1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.setSize(w, h);
  }

  /** Build the shaders of everything in the scene, shown or not, in the background. */
  warm() {
    // Shaders depend on the target they draw into, so prepare them for the composer's buffer.
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.readBuffer);
    void this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
    this.renderer.setRenderTarget(before);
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
  }

  dispose() {
    this.ao.dispose();
    this.bloom.dispose();
    this.composer.dispose();
  }
}
