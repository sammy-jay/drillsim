import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import { Sky } from "three/addons/objects/Sky.js";
import { Water } from "three/addons/objects/Water.js";
import { ENVS, PLANS, PLAN_LIST, RESERVOIR, openPlans, posAt, progressOf, testRate, wellName, wellTD, type Env, type FieldState, type PlanId, type ViewId } from "@/lib/field/model";
import { BOTTOM_FT, DS, HALF, PIT, buildEarth, formationAtPoint, oceanGeometry, seabedY, yAt, type Earth } from "./earth";
import { Wavefronts, makeJackup, makeLandRig, makeSeismic, makeSemisub, type Rig, type Seismic } from "./rigs";
import { makeEPF, makeOffshoreFacility, type Facility } from "./facilities";
import { makeTraffic, type Traffic } from "./traffic";
import { LightPool } from "./lights";
import { Post } from "./post";
import { IDLE_VIEW, WellVisual, planLine } from "./well";
import { clamp01, disposeTree, openEquip, seg, selectionRing, smooth } from "./kit";
import { jarBlow, stringOps } from "@/lib/field/ops";
import { Walker, voxelise, type VoxelGrid, type WalkSpot } from "./walk";

export type CameraId = ViewId | "bit";

export type WorldOptions = {
  /** null = automatic (follows the story). */
  xray: boolean | null;
  night: boolean;
  labels: boolean;
  weather: "clear" | "rain" | "storm";
  /** Slow automatic orbit. */
  cinematic: boolean;
  /** Plan highlighted while choosing the next well on the pad. */
  preview: PlanId | null;
  /** auto starts high and steps down if the frame rate drops. */
  quality: "auto" | "high" | "low";
  /** Fixed time of day, 0 = noon .. 1 = night. Overrides `night` when set. */
  nightLevel?: number;
  /** false = no mouse or touch camera controls (the page scrolls through the view). */
  interactive?: boolean;
};

/** Camera placement set from outside, e.g. a scripted fly-through. */
/**
 * A held camera. `lift` moves the picture centre up by that fraction of the screen height, so a
 * shot can frame its subject above a panel covering the bottom of the view; `fov` overrides the
 * vertical field of view.
 */
export type Shot = { pos: THREE.Vector3; target: THREE.Vector3; near?: number; lift?: number; fov?: number };

/** What the crosshair rests on while walking: a piece of equipment, or a hazard prop. */
export type Aim = { kind: "equip" | "hazard"; id: string; dist: number };

type Tween = { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number; dur: number };

/**
 * Everything that belongs to one location: the ground or seabed and the geology under it, the
 * rig, survey gear, production facility, traffic and the sea. A World shows one at a time and
 * can keep the others built, so switching between them doesn't build or compile anything.
 */
type Site = {
  env: Env;
  root: THREE.Group;
  earth: Earth;
  rig: Rig;
  seismic: Seismic;
  facility: Facility;
  traffic: Traffic;
  water: Water | null;
  options: Partial<Record<PlanId, THREE.Line>>;
  /** The section textures are painted (until then the site must not draw). */
  painted: boolean;
  /** Its shaders, compiled ahead of showing it. */
  compiled: Promise<void> | null;
  /** When it was last shown, for dropping the least recent one. */
  shownAt: number;
};

/** Let the page answer input and draw a frame between two pieces of heavy work. */
const yieldToPage = () => new Promise<void>((r) => setTimeout(r, 0));

/** The water normal map is the same for every scene: paint it once per page load. */
let waterCanvas: HTMLCanvasElement | null = null;

function waterNormals() {
  const t = new THREE.CanvasTexture(waterCanvas ?? (waterCanvas = paintWaterNormals()));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function paintWaterNormals() {
  // Tileable normal map from a sum of integer-frequency waves.
  const N = 256;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const waves: [number, number, number, number][] = [];
  let seed = 3;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const kx = Math.round((r() - 0.5) * 22);
    const ky = Math.round((r() - 0.5) * 22);
    if (!kx && !ky) continue;
    waves.push([kx, ky, r() * Math.PI * 2, 1 / Math.hypot(kx, ky)]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let dx = 0;
      let dy = 0;
      for (const [kx, ky, ph, a] of waves) {
        const arg = ((kx * x + ky * y) / N) * Math.PI * 2 + ph;
        const cs = Math.cos(arg) * a;
        dx += cs * kx;
        dy += cs * ky;
      }
      const nx = -dx * 0.09;
      const ny = -dy * 0.09;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Break up the repeating wave pattern, and let the sheet slide open over the cutaway (uOpen 0..1). */
function openWater(m: THREE.ShaderMaterial) {
  m.uniforms.uOpen = { value: 0 };
  m.fragmentShader = m.fragmentShader
    .replace("uniform float distortionScale;", "uniform float distortionScale;\nuniform float uOpen;")
    .replace(
      /vec4 getNoise\( vec2 uv \) \{[\s\S]*?return noise \* 0\.5 - 1\.0;\s*\}/,
      `vec4 getNoise( vec2 uv ) {
        vec2 a = mat2(0.80, 0.60, -0.60, 0.80) * uv;
        vec2 b = mat2(0.34, -0.94, 0.94, 0.34) * uv;
        vec4 noise = texture2D( normalSampler, uv / 103.0 + vec2( time / 17.0, time / 29.0 ) )
          + texture2D( normalSampler, a / 61.0 - vec2( time / -15.0, time / 23.0 ) )
          + texture2D( normalSampler, b / 487.0 + vec2( time / 101.0, time / 97.0 ) )
          + texture2D( normalSampler, a / 1391.0 - vec2( time / 109.0, time / -113.0 ) );
        return noise * 0.5 - 1.0;
      }`,
    )
    .replace(
      "#include <logdepthbuf_fragment>",
      `#include <logdepthbuf_fragment>
      if ( uOpen > 0.002 && abs( worldPosition.x ) < ${HALF.toFixed(1)} && worldPosition.z > 0.0 && worldPosition.z < ${PIT.toFixed(1)} * uOpen ) discard;`,
    );
  m.needsUpdate = true;
}

function rainField() {
  const n = 4000;
  const pos = new Float32Array(n * 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: "#c9d6e2", transparent: true, opacity: 0, depthWrite: false, fog: true });
  const lines = new THREE.LineSegments(g, m);
  lines.frustumCulled = false;
  const drops = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    drops[i * 3] = (Math.random() - 0.5) * 2;
    drops[i * 3 + 1] = Math.random();
    drops[i * 3 + 2] = (Math.random() - 0.5) * 2;
  }
  return { lines, drops, n };
}

/** Textures used by the materials under `root` (including ones kept in material userData). */
function texturesOf(root: THREE.Object3D) {
  const out = new Set<THREE.Texture>();
  const take = (v: unknown) => {
    if (v instanceof THREE.Texture && v.image) out.add(v);
  };
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      for (const v of Object.values(x)) take(v);
      for (const v of Object.values(x.userData)) take(v);
    }
  });
  // Biggest first: they take longest and are on show the most.
  return [...out].sort((a, b) => size(b) - size(a));
}

function size(t: THREE.Texture) {
  const i = t.image as { width?: number; height?: number } | undefined;
  return (i?.width ?? 0) * (i?.height ?? 0);
}

function stars() {
  const n = 1800;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.acos(Math.random() * 0.95);
    const R = 30000;
    pos[i * 3] = Math.sin(v) * Math.cos(u) * R;
    pos[i * 3 + 1] = Math.cos(v) * R;
    pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * R;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: "#dfe8ff", size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  return new THREE.Points(g, m);
}

export class World {
  private currentEnv: Env;
  /** The location on show. */
  get env() {
    return this.currentEnv;
  }
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sky: Sky;
  private skyScene = new THREE.Scene();
  /** The sky the reflections are baked from: kept, so its shader is built once and ahead of time. */
  private envSky: Sky | null = null;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envNight = -1;
  private lights!: LightPool;
  /** The sky changed enough that metal reflections need a new environment map. */
  private envDirty = true;
  /**
   * Getting ready to draw: the section textures paint a slice per frame and the shaders compile
   * in the background, so the page around the scene keeps responding. Nothing draws until both are done.
   */
  private shaders: "cold" | "busy" | "ready" = "cold";
  private sun = new THREE.DirectionalLight("#fff4e0", 3);
  private hemi = new THREE.HemisphereLight("#cfe3ff", "#6b5a40", 1.1);
  private starField: THREE.Points;
  private water: Water | null = null;
  private earth!: Earth;
  private well!: WellVisual;
  private wellKey = "";
  private pads: WellVisual[] = [];
  private padKey = "";
  private options: Partial<Record<PlanId, THREE.Line>> = {};
  private sites = new Map<Env, Site>();
  private site: Site | null = null;
  /** Site builds run one after another. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Each site's build, so asking again for one already built (or on its way) costs nothing. */
  private preparing = new Map<Env, Promise<boolean>>();
  /** Someone is waiting on a site: compile flat out rather than leaving the GPU room for frames. */
  private rush = 0;
  private disposed = false;
  /** The sky reflections exist: shaders compiled before then would all rebuild once they do. */
  private envReady: Promise<void> = Promise.resolve();
  private sunDir = new THREE.Vector3(0, 1, 0);
  private rig!: Rig;
  private seismic!: Seismic;
  private waves = new Wavefronts();
  private facility!: Facility;
  private traffic!: Traffic;
  private resizeObs: ResizeObserver;

  private night = 0;
  private xk = 0;
  private lastViewN = -1;
  private mode: CameraId = "survey";
  private tween: Tween | null = null;
  private follow: THREE.Vector3 | null = null;
  private floorY = 10;
  private t = 0;
  private frameMs = 16;
  private wk = 0;
  private exposure = 0.6;
  private rain = rainField();
  private flash = 0;
  private flashTimer = 8;
  private lightningN = 0;
  private shakeK = 0;
  private post: Post;
  /** 2 = occlusion + glow, 1 = glow, 0 = plain. */
  private level = 2;
  private autoLevel = 2;
  private slow = 0;
  /** When set, the camera holds this shot and ignores presets and orbiting. */
  shot: Shot | null = null;
  /** Labels that fade in by camera distance. */
  private lod: CSS2DObject[] = [];
  private ring = selectionRing();
  private sel: { id: string; obj: THREE.Object3D; r: number } | null = null;
  /** Anchors that follow the string downhole: bit, BHA and casing shoes. */
  private bitTag = new THREE.Object3D();
  private bhaTag = new THREE.Object3D();
  private shoeTags = [0, 1, 2].map(() => new THREE.Object3D());
  private pickPoint = new THREE.Object3D();
  private press: { x: number; y: number; t: number } | null = null;
  private unlisten: () => void = () => {};
  /** First-person walking (onshore location only). */
  private walker: Walker | null = null;
  private grid: VoxelGrid | null = null;
  private aimed: Aim | null = null;
  private aimClock = 0;
  /** Props added by a training scenario (hazards). They are walked around and can be aimed at. */
  readonly extras = new THREE.Group();
  /** Click while walking with the pointer locked. */
  onWalkClick: ((aim: Aim | null) => void) | null = null;
  opts: WorldOptions = { xray: null, night: false, labels: true, weather: "clear", cinematic: false, preview: null, quality: "auto" };

  /**
   * `defer` leaves the scene empty: `prepareEnv` then builds the site in pieces between frames
   * and `showEnv` puts it on show, so the page stays responsive while it loads.
   */
  constructor(container: HTMLElement, env: Env, o: { defer?: boolean } = {}) {
    this.currentEnv = env;
    this.container = container;
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    // Checking each shader for errors asks the driver for its log, which waits for the compile to
    // finish and undoes background compiling: seconds of frozen page on integrated graphics.
    // Development keeps the check so shader mistakes still show.
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    // Asked (and remembered) now, while the GPU is idle: the first texture upload would ask
    // mid-compile and wait behind every shader in the queue.
    this.renderer.capabilities.getMaxAnisotropy();
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.62;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    const ls = this.labelRenderer.domElement.style;
    ls.position = "absolute";
    ls.inset = "0";
    ls.pointerEvents = "none";
    container.appendChild(this.labelRenderer.domElement);

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.5, 60000);
    this.camera.position.set(-420, 300, 620);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 4200;
    this.controls.target.set(0, -40, 0);
    this.controls.addEventListener("start", () => {
      this.tween = null;
    });

    // Sky, sun and environment lighting.
    this.sky = new Sky();
    this.sky.scale.setScalar(45000);
    const su = this.sky.material.uniforms;
    su.turbidity.value = 3.2;
    su.rayleigh.value = 1.1;
    su.mieCoefficient.value = 0.003;
    su.mieDirectionalG.value = 0.82;
    su.cloudCoverage.value = 0.32;
    this.sky.userData.noAO = true;
    this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.starField = stars();
    this.scene.add(this.starField);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -260;
    sc.right = sc.top = 260;
    sc.near = 10;
    sc.far = 2200;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.2;
    this.sun.target.position.set(40, 0, -40);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.Fog("#b4c2cc", 4000, 18000);

    this.scene.add(this.waves.group, this.rain.lines);
    this.lights = new LightPool(this.scene);
    this.lights.adopt(this.scene);
    this.post = new Post(this.renderer, this.scene, this.camera, w, h);
    if (o.defer) {
      // Nothing to draw yet: the effect passes compile while the site is built, and the sky
      // is baked into reflections once its shader is ready (a later re-bake costs little).
      void this.post.warmPasses();
      this.envReady = Promise.all([this.post.prepare(this.sky), this.prepareBake()]).then(() => {
        if (!this.disposed && this.envDirty) this.bakeEnv();
      });
    } else {
      const site = this.buildSite(env);
      this.sites.set(env, site);
      this.show(site);
    }

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.applySky(0);

    // Equipment picking: anchors that move with the string, the selection ring, distance-faded labels.
    this.bitTag.userData = { equip: "bit", r: 5 };
    this.bhaTag.userData = { equip: "bha", r: 6 };
    for (const t of this.shoeTags) t.userData = { equip: "casing", r: 4 };
    this.scene.add(this.bitTag, this.bhaTag, ...this.shoeTags, this.pickPoint, this.ring, this.extras);
    this.findLabels();
    const el = this.renderer.domElement;
    const down = (e: PointerEvent) => {
      this.press = e.button === 0 && e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    };
    const up = (e: PointerEvent) => {
      const p = this.press;
      this.press = null;
      if (!p || this.opts.interactive === false) return;
      if (this.walker) {
        if (this.walker.locked) this.onWalkClick?.(this.aimed);
        else if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) this.walker.lock();
        return;
      }
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6 || performance.now() - p.t > 450) return;
      const id = this.pick(e.clientX, e.clientY);
      if (id) openEquip(id);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    this.unlisten = () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
    };
  }

  /* ---------------------------- sites ---------------------------- */

  /** Builds a site in pieces, yielding between them so a caller can let the page breathe. */
  /** Builds a site a piece at a time, handing back each piece as it is added. */
  private *siteParts(env: Env): Generator<THREE.Object3D[], Site, void> {
    const root = new THREE.Group();
    root.name = `site-${env}`;
    const earth = buildEarth(env);
    root.add(earth.group);
    const options: Site["options"] = {};
    for (const pl of PLAN_LIST) {
      const l = planLine(env, pl.id, pl.color);
      l.visible = false;
      options[pl.id] = l;
      root.add(l);
    }
    yield [earth.group, ...Object.values(options)];
    const rig = env === "onshore" ? makeLandRig() : env === "shallow" ? makeJackup() : makeSemisub();
    root.add(rig.root, rig.world);
    yield [rig.root, rig.world];
    const seismic = makeSeismic(env !== "onshore");
    root.add(seismic.group);
    yield [seismic.group];
    const facility = env === "onshore" ? makeEPF() : makeOffshoreFacility(env);
    root.add(facility.group);
    yield [facility.group];
    const traffic = makeTraffic(env !== "onshore");
    root.add(traffic.group);
    let water: Water | null = null;
    if (env !== "onshore") {
      water = new Water(oceanGeometry(), {
        textureWidth: 512,
        textureHeight: 512,
        waterNormals: waterNormals(),
        sunDirection: new THREE.Vector3(),
        sunColor: 0xffffff,
        waterColor: env === "deep" ? 0x062f45 : 0x0d4a58,
        distortionScale: 2.8,
        fog: true,
      });
      water.rotation.x = -Math.PI / 2;
      water.material.uniforms.size.value = 1.5;
      openWater(water.material);
      root.add(water);
    }
    yield water ? [traffic.group, water] : [traffic.group];
    // Lamps join the shared pool now, so the light count (and so every shader) never changes.
    this.lights.adopt(root);
    this.lights.park(root);
    return { env, root, earth, rig, seismic, facility, traffic, water, options, painted: false, compiled: null, shownAt: 0 };
  }

  private buildSite(env: Env) {
    const parts = this.siteParts(env);
    for (;;) {
      const r = parts.next();
      if (r.done) return r.value;
    }
  }

  /** Labels that fade in by camera distance, from what is in the scene now. */
  private findLabels() {
    this.lod = [];
    this.scene.traverse((o) => {
      if (o instanceof CSS2DObject && o.userData.range) this.lod.push(o);
    });
  }

  /** Put a built site on show in place of the current one. */
  private show(site: Site) {
    const old = this.site;
    if (old === site) return;
    if (old) {
      this.scene.remove(old.root);
      // Labels of a site out of the scene would stay on the page.
      old.root.traverse((o) => {
        if (o instanceof CSS2DObject) o.element.remove();
      });
    }
    this.scene.add(site.root);
    site.shownAt = performance.now();
    this.site = site;
    this.currentEnv = site.env;
    this.earth = site.earth;
    this.rig = site.rig;
    this.seismic = site.seismic;
    this.facility = site.facility;
    this.traffic = site.traffic;
    this.water = site.water;
    this.options = site.options;
    if (old) {
      // What belonged to the old location starts over.
      this.well?.dispose();
      this.wellKey = "";
      for (const w of this.pads) w.dispose();
      this.pads = [];
      this.padKey = "";
      this.walker?.dispose();
      this.walker = null;
      this.grid = null;
      this.aimed = null;
      this.sel = null;
      this.tween = null;
      this.follow = null;
      this.lastViewN = -1;
    }
    this.applySky(this.night);
    this.findLabels();
    this.dropOldSites();
  }

  /** Keep at most three sites built (two on low quality, to spare memory); drop the least recent. */
  private dropOldSites() {
    const max = this.opts.quality === "low" ? 2 : 3;
    const spare = [...this.sites.values()].filter((x) => x !== this.site).sort((a, b) => a.shownAt - b.shownAt);
    while (this.sites.size > max && spare.length) {
      const x = spare.shift()!;
      this.sites.delete(x.env);
      this.preparing.delete(x.env);
      this.lights.release(x.root);
      disposeTree(x.root);
      x.water?.material.dispose();
    }
  }

  /**
   * Gets the site for `env` ready in the background while the current one keeps drawing: builds
   * it a piece per task, waits for its textures and compiles its shaders. Resolves true once
   * `showEnv(env)` can swap to it without stalling a frame. `urgent` is for a site someone is
   * waiting to see: its shaders (and those of any build ahead of it) compile all at once.
   */
  prepareEnv(env: Env, urgent = false): Promise<boolean> {
    let p = this.preparing.get(env);
    if (!p) {
      p = this.queue.then(() => this.buildSiteInSteps(env));
      this.queue = p.catch(() => {});
      this.preparing.set(env, p);
      // A failed or abandoned build can be tried again.
      void p.then((ok) => {
        if (!ok && this.preparing.get(env) === p) this.preparing.delete(env);
      }, () => this.preparing.delete(env));
    }
    if (!urgent) return p;
    this.rush++;
    const done = () => {
      this.rush--;
    };
    p.then(done, done);
    return p;
  }

  private async buildSiteInSteps(env: Env) {
    if (this.disposed) return false;
    let site = this.sites.get(env);
    if (!site) {
      // Each piece's shaders start compiling (on the GPU's own threads) while the next is built:
      // all at once when someone is waiting, else one piece after another. They wait for the sky
      // reflections, which change every shader.
      let chain = this.envReady;
      const all: Promise<void>[] = [];
      const hurry = () => this.rush > 0;
      const parts = this.siteParts(env);
      for (;;) {
        const r = parts.next();
        if (r.done) {
          site = r.value;
          break;
        }
        const piece = r.value;
        const p = (hurry() ? this.envReady : chain).then(() => this.post.prepare(piece, hurry));
        chain = p;
        all.push(p);
        await yieldToPage();
        if (this.disposed) return false;
      }
      site.compiled = Promise.all(all).then(() => {});
      this.sites.set(env, site);
    }
    // Shaders don't depend on the pixels: they compile while the rock paints and textures upload.
    const root = site.root;
    const compiled = (site.compiled ??= this.envReady.then(() => this.post.prepare(root, () => this.rush > 0)));
    while (!site.painted) {
      site.painted = site.earth.paint(performance.now() + 12);
      if (!site.painted) await yieldToPage();
      if (this.disposed) return false;
    }
    // Upload the big textures one per task now, rather than all in the first frame that draws them.
    for (const t of texturesOf(site.root)) {
      this.renderer.initTexture(t);
      await yieldToPage();
      if (this.disposed) return false;
    }
    await compiled;
    return !this.disposed;
  }

  /** Swap to a site `prepareEnv` has made ready. Returns false if it isn't. */
  showEnv(env: Env) {
    const site = this.sites.get(env);
    if (!site || !site.painted) return false;
    this.show(site);
    return true;
  }

  /* ---------------------------- equipment picking ---------------------------- */

  private static shown(o: THREE.Object3D | null) {
    for (let x = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  }

  private anchors(withLabels = false) {
    const out: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.userData.equip) return;
      if (o.userData.r === undefined && !withLabels) return;
      if (World.shown(o)) out.push(o);
    });
    return out;
  }

  /** Equipment id under a screen point: the nearest anchor to what the ray hits, or the rock there. */
  pick(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObject(this.scene, true).filter((h) => {
      const o = h.object as THREE.Mesh;
      if (!(o.isMesh || (o as unknown as THREE.InstancedMesh).isInstancedMesh) || o === this.sky) return false;
      const m = o.material as THREE.Material | THREE.Material[];
      const op = Array.isArray(m) ? 1 : (m as THREE.Material & { opacity?: number }).opacity ?? 1;
      return op > 0.05 && World.shown(o);
    });
    if (!hits.length) return null;
    const list = this.anchors();
    const w = new THREE.Vector3();
    for (const h of hits.slice(0, 4)) {
      let best: THREE.Object3D | null = null;
      let score = 1;
      for (const a of list) {
        const d = a.getWorldPosition(w).distanceTo(h.point) / a.userData.r;
        if (d < score) {
          score = d;
          best = a;
        }
      }
      if (best) {
        this.select(best.userData.equip, best);
        return best.userData.equip;
      }
      // Rock on the cutaway.
      let earth = false;
      for (let x: THREE.Object3D | null = h.object; x; x = x.parent) if (x === this.earth.group) earth = true;
      if (earth) {
        const f = formationAtPoint(this.env, h.point);
        if (f) {
          this.pickPoint.position.copy(h.point);
          this.pickPoint.userData = { equip: `fm-${f.id}`, r: 5 };
          this.select(`fm-${f.id}`, this.pickPoint);
          return `fm-${f.id}`;
        }
      }
    }
    return null;
  }

  /** Where an item is in the scene now, if it is there and visible. */
  private find(id: string) {
    const all = this.anchors(true).filter((o) => o.userData.equip === id);
    // Prefer pick anchors that carry a label, then any anchor, then a label.
    return all.find((o) => o.userData.r !== undefined && o.children.some((c) => c instanceof CSS2DObject)) ?? all.find((o) => o.userData.r !== undefined) ?? all[0] ?? null;
  }

  private formationPoint(id: string) {
    const l = this.earth.labels.find((x) => x.userData.equip === id);
    return l ? l.position.clone() : null;
  }

  /** Mark an item with the pulsing ring (null clears it). */
  select(id: string | null, obj?: THREE.Object3D) {
    if (!id) {
      this.sel = null;
      return;
    }
    let o = obj ?? this.find(id);
    if (!o && id.startsWith("fm-")) {
      const p = this.formationPoint(id);
      if (p) {
        this.pickPoint.position.copy(p).setX(p.x + 60);
        this.pickPoint.userData = { equip: id, r: 8 };
        o = this.pickPoint;
      }
    }
    this.sel = o ? { id, obj: o, r: o.userData.r ?? 5 } : null;
  }

  /** Fly to an item and mark it. Returns false if it is not in the scene right now. */
  focusEquip(id: string) {
    this.select(id);
    if (!this.sel) return false;
    const p = this.sel.obj.getWorldPosition(new THREE.Vector3());
    const r = this.sel.r;
    const dist = id.startsWith("fm-") ? 120 : THREE.MathUtils.clamp(r * 4.2, 12, 280);
    let to: THREE.Vector3;
    if (p.y < seabedY(this.env) - 3) {
      // Underground: look at the cutaway from the front with x-ray on.
      this.mode = "section";
      to = new THREE.Vector3(p.x + dist * 0.3, p.y + dist * 0.15, Math.max(p.z, 0) + dist);
    } else {
      this.mode = "rig";
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      if (dir.y < 0.3) dir.setY(0.3).normalize();
      to = p.clone().addScaledVector(dir, dist);
    }
    this.follow = null;
    this.tween = { from: this.camera.position.clone(), to, tFrom: this.controls.target.clone(), tTo: p, t: 0, dur: 1.5 };
    return true;
  }

  get stats() {
    return { ms: this.frameMs };
  }

  /* ---------------------------- walking ---------------------------- */

  get walking() {
    return Boolean(this.walker);
  }
  /** Pointer captured for mouse look. */
  get walkLocked() {
    return this.walker?.locked ?? false;
  }
  /** What the crosshair rests on (updated a few times a second). */
  get aim() {
    return this.aimed;
  }
  /** Footsteps taken so far, for the footstep sound. */
  get steps() {
    return this.walker?.steps ?? 0;
  }
  /** Feet position and heading while walking: x, y, z, yaw. */
  get walkPose() {
    const w = this.walker;
    return w ? { x: w.pos.x, y: w.pos.y, z: w.pos.z, yaw: w.yaw, moving: w.speed > 0.2 } : null;
  }

  /** Where the rig stands along the row of slots (scene x). */
  rigX(s: FieldState) {
    return this.slotX(s);
  }

  /** Named places to start from or jump to on the location. */
  walkSpots(s: FieldState): WalkSpot[] {
    if (this.env !== "onshore") return [];
    const x0 = this.slotX(s);
    const F = this.floorY;
    // Each spot looks at something: heading and tilt follow from the target.
    const at = (id: string, label: string, x: number, z: number, y: number | undefined, t: [number, number, number]): WalkSpot => {
      const eye = (y ?? 0.3) + 1.68;
      return { id, label, x, z, y, yaw: Math.atan2(-(t[0] - x), -(t[2] - z)), pitch: Math.atan2(t[1] - eye, Math.hypot(t[0] - x, t[2] - z)) };
    };
    return [
      at("gate", "Location entrance", x0 + 24, 5.4, undefined, [x0 + 4, 6, -1]),
      at("floor", "Drill floor", x0 + 3.6, 4.6, F, [x0, F + 1, 0]),
      at("cabin", "Driller's position", x0 + 3.5, -2.2, F, [x0, F + 1.6, 0.6]),
      at("pits", "Mud pits & shakers", 47.2, -3.9, 2.9, [38, 3.6, -4.3]),
      at("pumps", "Mud pumps", 34, -24.5, undefined, [40, 1.4, -20]),
      at("choke", "Choke manifold", 24.5, -8.2, undefined, [28, 1.2, -11.5]),
      at("koomey", "BOP accumulator", -22, -5.5, undefined, [-26, 1.2, -8]),
      at("pipe", "Pipe racks & catwalk", x0 + 3.2, -31, undefined, [x0 + 5.8, 1.4, -22.5]),
    ];
  }

  /** Build the walkable grid from the scene as it stands now. */
  private buildGrid() {
    const t0 = performance.now();
    const skip = (o: THREE.Object3D) => (o as THREE.Mesh).material instanceof THREE.ShaderMaterial;
    this.grid = voxelise([this.rig.root, this.facility.group, this.extras], { x0: -64, x1: 64, z0: -98, z1: 10, y0: -3, y1: 14.5 }, skip);
    return performance.now() - t0;
  }

  /** Step into the scene at human scale. Returns false off the onshore location. */
  enterWalk(s: FieldState, spot = "gate") {
    if (this.env !== "onshore") return false;
    const ms = this.buildGrid();
    this.walker?.dispose();
    this.walker = new Walker(this.grid!, this.renderer.domElement);
    // A wider view at eye level, closer to what a person takes in.
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    const sp = this.walkSpots(s).find((x) => x.id === spot) ?? this.walkSpots(s)[0];
    this.walker.place(sp);
    this.tween = null;
    this.follow = null;
    this.shot = null;
    this.select(null);
    this.controls.enabled = false;
    void ms;
    return true;
  }

  /** Re-read the scene (after props were added or moved) without moving the walker. */
  refreshWalk() {
    if (!this.walker) return;
    this.buildGrid();
    const w = this.walker;
    const pose = { id: "here", label: "", x: w.pos.x, z: w.pos.z, y: w.pos.y, yaw: w.yaw, pitch: w.pitch };
    w.dispose();
    this.walker = new Walker(this.grid!, this.renderer.domElement);
    this.walker.place(pose);
  }

  walkTo(s: FieldState, spot: string) {
    const sp = this.walkSpots(s).find((x) => x.id === spot);
    if (sp && this.walker) this.walker.place(sp);
  }

  /** Capture the mouse for looking around (needs a click or key press). */
  lockPointer() {
    this.walker?.lock();
  }
  unlockPointer() {
    this.walker?.unlock();
  }

  /** Back to the orbit camera, looking at where the walker was. */
  exitWalk(s: FieldState) {
    const w = this.walker;
    if (!w) return;
    const p = w.pos.clone();
    w.dispose();
    this.walker = null;
    this.aimed = null;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = this.opts.interactive !== false;
    this.mode = "rig";
    this.camera.position.set(p.x + 26, p.y + 14, p.z + 30);
    this.controls.target.copy(p).setY(p.y + 2);
    void s;
  }

  /** The nearest hazard prop or equipment anchor to what the crosshair hits, within reach. */
  private findAim(): Aim | null {
    const ray = new THREE.Raycaster();
    ray.far = 16;
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const roots = [this.extras, this.rig.root, this.facility.group];
    const hits = ray.intersectObjects(roots, true).filter((h) => (h.object as THREE.Mesh).isMesh && World.shown(h.object));
    const cam = this.camera.position;
    const dir = ray.ray.direction;
    const w = new THREE.Vector3();
    // Hazard props: aimed when the ray passes close to the anchor, even through a gap.
    let best = null as Aim | null;
    let bestScore = 1;
    this.extras.traverse((o) => {
      const id = o.userData.hazard as string | undefined;
      if (!id || !World.shown(o)) return;
      o.getWorldPosition(w);
      const along = w.clone().sub(cam).dot(dir);
      if (along < 0.3 || along > 14) return;
      const off = w.clone().sub(cam).addScaledVector(dir, -along).length();
      const sc = off / ((o.userData.r as number) ?? 1);
      // Something solid in front of it hides it.
      if (hits.length && hits[0].distance < along - (o.userData.r ?? 1) - 0.6) return;
      if (sc < bestScore) {
        bestScore = sc;
        best = { kind: "hazard", id, dist: along };
      }
    });
    if (best) return best;
    if (!hits.length) return null;
    const h = hits[0];
    let pick: THREE.Object3D | null = null;
    let score = 1;
    for (const a of this.anchors()) {
      const d = a.getWorldPosition(w).distanceTo(h.point) / Math.min(a.userData.r as number, 5);
      if (d < score) {
        score = d;
        pick = a;
      }
    }
    return pick ? { kind: "equip", id: pick.userData.equip as string, dist: h.distance } : null;
  }


  /** True once the scene has everything it needs to draw (until then frames only advance the state). */
  get ready() {
    return Boolean(this.site?.painted) && this.shaders === "ready";
  }

  /** Lightning strikes so far (the audio plays thunder for each new one). */
  get lightning() {
    return this.lightningN;
  }

  /** Kick the camera, e.g. for perforating guns. */
  shake(k: number) {
    this.shakeK = Math.max(this.shakeK, k);
  }

  /** Where the camera is relative to the sound sources. */
  listen() {
    const cam = this.camera.position;
    const near = (v: THREE.Vector3, r: number) => clamp01(1 - (cam.distanceTo(v) - 40) / r);
    return {
      rig: near(this.rig.focus(), 700),
      fac: near(this.facility.focus, this.env === "onshore" ? 600 : 1100),
      under: this.env !== "onshore" && cam.y < 0,
      deep: this.xk > 0.5 && (this.mode === "section" || this.mode === "bit"),
      heli: this.traffic.heliPos ? near(this.traffic.heliPos, 650) : 0,
    };
  }

  /** PNG of the current frame. */
  snapshot() {
    this.draw(0);
    return this.renderer.domElement.toDataURL("image/png");
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  private draw(dt: number) {
    // Every level draws through the same buffer: switching to the screen would rebuild all the shaders.
    this.post.render(dt, { bloom: this.level > 0, ao: this.level === 2 && this.camera.position.y > seabedY(this.env) - 400, dist: this.camera.position.distanceTo(this.controls.target), night: this.night });
  }

  /** Drop one level of automatic quality now, rather than after seconds of slow frames. */
  stepDown() {
    if (this.opts.quality !== "auto" || this.autoLevel === 0) return false;
    this.autoLevel--;
    this.slow = 0;
    return true;
  }

  /** Pick the rendering quality, stepping down when the machine cannot keep up. */
  private setQuality(realDt: number) {
    if (this.opts.quality === "auto" && document.visibilityState === "visible") {
      this.slow = realDt > 1 / 24 ? this.slow + realDt : Math.max(0, this.slow - realDt * 1.5);
      if (this.slow > 4 && this.t > 6 && this.autoLevel > 0) {
        this.autoLevel--;
        this.slow = 0;
      }
    }
    const want = this.opts.quality === "high" ? 2 : this.opts.quality === "low" ? 0 : this.autoLevel;
    if (want === this.level) return;
    this.level = want;
    const pr = Math.min(window.devicePixelRatio, want === 2 ? 1.75 : want === 1 ? 1.25 : 0.9);
    this.renderer.setPixelRatio(pr);
    this.post.setPixelRatio(pr);
  }

  private applySky(night: number) {
    const elev = THREE.MathUtils.lerp(38, -7, night);
    const azim = 52;
    const phi = THREE.MathUtils.degToRad(90 - elev);
    const theta = THREE.MathUtils.degToRad(azim);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(sunDir);
    this.sunDir.copy(night > 0.6 ? new THREE.Vector3(0.39, 0.87, 0.29) : sunDir).normalize();
    this.sun.intensity = THREE.MathUtils.lerp(4.2, 0.3, night);
    this.sun.color.set(night > 0.6 ? "#9fb4ff" : "#fff1dc");
    this.hemi.intensity = THREE.MathUtils.lerp(0.55, 0.12, night);
    this.exposure = THREE.MathUtils.lerp(0.58, 0.95, night);
    (this.starField.material as THREE.PointsMaterial).opacity = smooth((night - 0.5) * 2);
    if (this.water) {
      this.water.material.uniforms.sunDirection.value.copy(sunDir).normalize();
      this.water.material.uniforms.sunColor.value.set(night > 0.5 ? "#203050" : "#ffffff");
    }
    // Reflections for metal: regenerate the sky environment map when the light changes.
    if (Math.abs(night - this.envNight) > 0.12 || this.envNight < 0) this.envDirty = true;
  }

  /** Bakes the sky into the environment map for the current time of day. */
  private bakeSky() {
    if (!this.envSky) {
      const s = new Sky();
      s.scale.setScalar(1000);
      s.material.uniforms.turbidity.value = 3.2;
      s.material.uniforms.rayleigh.value = 1.1;
      this.skyScene.add(s);
      this.envSky = s;
    }
    return this.envSky;
  }

  /**
   * Builds the shaders the reflection bake draws with (its sky, and the generator's filters)
   * without blocking, so the bake itself doesn't stall the page while they link. The generator
   * only makes its filter materials part way through a bake, so a dry run on an empty scene,
   * with its drawing switched off, makes them first.
   */
  private async prepareBake() {
    const g = this.pmrem as unknown as {
      _renderCube: (...a: unknown[]) => void;
      _ggxMaterial: THREE.ShaderMaterial | null;
      _integrationMaterial: THREE.ShaderMaterial | null;
      _boxMesh: THREE.Mesh;
      _sourceTarget: THREE.WebGLRenderTarget | null;
    };
    const sky = this.bakeSky();
    try {
      if (!g._ggxMaterial && typeof g._renderCube === "function") {
        const draw = g._renderCube;
        g._renderCube = () => {};
        try {
          this.pmrem.fromScene(new THREE.Scene()).dispose();
        } finally {
          g._renderCube = draw;
        }
      }
      const filters = [g._ggxMaterial, g._integrationMaterial].filter((m): m is THREE.ShaderMaterial => Boolean(m));
      const box = g._boxMesh?.geometry;
      const target = g._sourceTarget;
      if (!box || !target) return this.post.compileAlone([sky], null);
      await this.post.compileAlone([sky, ...filters.map((m) => new THREE.Mesh(box, m))], target);
    } catch {
      // A three.js without these internals: the bake just compiles them itself.
    }
  }

  private bakeEnv() {
    this.envDirty = false;
    const night = this.night;
    this.envNight = night;
    const s = this.bakeSky();
    s.material.uniforms.sunPosition.value.copy(this.sky.material.uniforms.sunPosition.value);
    this.envRT?.dispose();
    this.envRT = this.pmrem.fromScene(this.skyScene);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.1, 0.05, night);
  }

  /* ---------------------------- camera ---------------------------- */

  private presets(id: CameraId, s: FieldState): [THREE.Vector3, THREE.Vector3] {
    const top = seabedY(this.env);
    const rf = this.rig.focus();
    switch (id) {
      case "survey":
        return [new THREE.Vector3(-120, 420, 760), new THREE.Vector3(0, -60, 40)];
      case "overview":
        return this.env === "onshore"
          ? [new THREE.Vector3(-260, 150, 330), new THREE.Vector3(30, -30, -20)]
          : [new THREE.Vector3(-330, 170, 420), new THREE.Vector3(30, -40, -20)];
      case "rig":
        return [rf.clone().add(new THREE.Vector3(44, 13, 62)), rf.clone().add(new THREE.Vector3(0, 13, 0))];
      case "section": {
        const wide = this.wideView(s);
        if (wide) return wide;
        const f = this.focusPoint(s);
        return [new THREE.Vector3(f.x + 48, f.y + 26, 150), f];
      }
      case "bit": {
        const f = this.focusPoint(s);
        return [new THREE.Vector3(f.x + 8, f.y + 5, 34), f];
      }
      case "facility": {
        const f = this.facility.focus;
        return this.env === "onshore"
          ? [f.clone().add(new THREE.Vector3(-84, 52, 112)), f.clone()]
          : [f.clone().add(new THREE.Vector3(-260, 120, 330)), f.clone()];
      }
      case "subsea":
        return this.env === "onshore"
          ? [new THREE.Vector3(this.slotX(s) + 20, 4, 30), new THREE.Vector3(this.slotX(s), -6, 0)]
          : [new THREE.Vector3(this.slotX(s) + 36, top + 18, 54), new THREE.Vector3(this.slotX(s), top + 6, 0)];
    }
  }

  /** Depth the section camera should look at. */
  private focusDepth(s: FieldState) {
    const P = PLANS[s.drill.plan];
    if (s.task?.id === "logs") return this.toolDepth(s) ?? s.drill.depth;
    if (s.stage === "complete" || s.stage === "produce") return (P.perf[0] + P.perf[1]) / 2;
    if (s.stage === "evaluate") return Math.min(s.drill.depth, P.perf[0] + 70);
    if (s.stage === "plan" || s.stage === "survey") return 6000;
    const o = stringOps(s);
    return Math.max(300, o.run ? o.run.md : o.fish && this.mode === "bit" ? o.fish.top : o.bitDepth);
  }
  private focusPoint(s: FieldState) {
    const at = posAt(s.drill, this.focusDepth(s));
    return new THREE.Vector3(at.x, yAt(this.env, at.tvd), 0);
  }
  /** Pull back to show every path while choosing the next well, and the whole field on production. */
  private wideView(s: FieldState): [THREE.Vector3, THREE.Vector3] | null {
    const choosing = s.stage === "plan" || (s.stage === "complete" && s.done.tree && !s.done.rigdown);
    if (!choosing && !(s.stage === "produce" && s.wells.length)) return null;
    const y = yAt(this.env, 5600);
    return [new THREE.Vector3(70, y + 60, 330), new THREE.Vector3(30, y, 0)];
  }
  private slotX(s: FieldState) {
    const from = PLANS[s.drill.plan].slotX;
    if (s.task?.id !== "skid" || !s.nextPlan) return from;
    return THREE.MathUtils.lerp(from, PLANS[s.nextPlan].slotX, smooth(seg(progressOf(s, "skid"), 0.2, 0.85)));
  }

  /** Fly the camera to a preset. Section and bit views keep following the bit. */
  goTo(id: CameraId, s: FieldState, instant = false) {
    this.mode = id;
    const [p, t] = this.presets(id, s);
    this.follow = id === "section" || id === "bit" ? t.clone() : null;
    if (instant) {
      this.camera.position.copy(p);
      this.controls.target.copy(t);
      this.tween = null;
      return;
    }
    this.tween = { from: this.camera.position.clone(), to: p, tFrom: this.controls.target.clone(), tTo: t, t: 0, dur: 1.8 };
  }

  /** Camera position and target of a preset view, for scripted shots. */
  presetOf(id: CameraId, s: FieldState): [THREE.Vector3, THREE.Vector3] {
    return this.presets(id, s);
  }

  get cameraMode() {
    return this.mode;
  }

  /* ---------------------------- state → scene ---------------------------- */

  /** Where the string, the fish and any special tools are right now. */
  private toolDepth(s: FieldState) {
    if (s.task?.id !== "logs") return null;
    const p = progressOf(s, "logs");
    const td = wellTD(s.drill);
    const shoe = PLANS[s.drill.plan].shoes[1];
    return p < 0.3 ? (td * p) / 0.3 : td - ((td - shoe) * (p - 0.3)) / 0.7;
  }

  /** One visual per well on the pad. The active one is rebuilt when a sidetrack changes its path. */
  private syncWells(s: FieldState) {
    const d = s.drill;
    const key = `${d.plan}|${d.sidetracks.join()}|${s.wells.length}`;
    if (key !== this.wellKey) {
      this.wellKey = key;
      this.well?.dispose();
      this.well = new WellVisual(this.env, d.plan, d.sidetracks, d.lost, true, wellName(s.wells.length));
      this.scene.add(this.well.group);
      this.lights.adopt(this.well.group);
    }
    const pk = s.wells.map((w) => `${w.plan}|${w.sidetracks.join()}`).join(";");
    if (pk !== this.padKey) {
      this.padKey = pk;
      for (const w of this.pads) w.dispose();
      this.pads = s.wells.map((w) => {
        const v = new WellVisual(this.env, w.plan, w.sidetracks, w.lost, false, w.name);
        this.scene.add(v.group);
        return v;
      });
    }
  }

  update(s: FieldState, realDt: number) {
    // A deferred world draws nothing until its first site is on show.
    if (!this.site) return;
    const t0 = performance.now();
    const dt = Math.max(0, Math.min(realDt, 0.1));
    this.t += dt;
    const t = this.t;
    const env = this.env;
    const p = (id: string) => progressOf(s, id);
    const done = (id: string) => Boolean(s.done[id]);
    const d = s.drill;
    this.setQuality(realDt);
    this.syncWells(s);
    const ops = stringOps(s);
    const producing = s.stage === "produce" && s.prod.online;

    if (s.view.n !== this.lastViewN) {
      const first = this.lastViewN < 0;
      this.lastViewN = s.view.n;
      this.goTo(s.view.id, s, first);
    }

    // Day / night.
    const nightTarget = this.opts.nightLevel ?? (this.opts.night ? 1 : 0);
    if (Math.abs(this.night - nightTarget) > 0.001) {
      // A fixed time of day is there from the first frame; switching day and night fades.
      const snap = this.opts.nightLevel !== undefined && this.t < 0.25;
      this.night = snap ? nightTarget : this.night + Math.sign(nightTarget - this.night) * Math.min(Math.abs(nightTarget - this.night), dt * 0.6);
      this.applySky(this.night);
    }
    // One bake for the starting time of day (it snaps on the first frame), then on big changes.
    if (this.envDirty) this.bakeEnv();
    this.sky.material.uniforms.time.value = t;

    // Weather: overcast sky, rain streaks, lightning.
    const wTarget = this.opts.weather === "storm" ? 1 : this.opts.weather === "rain" ? 0.6 : 0;
    this.wk += (wTarget - this.wk) * Math.min(1, dt * 0.8);
    const wk = this.wk;
    const su = this.sky.material.uniforms;
    su.cloudCoverage.value = 0.32 + 0.55 * wk;
    su.turbidity.value = 3.2 + 2.5 * wk;
    this.renderer.toneMappingExposure = this.exposure * (1 - 0.3 * wk) * (1 + this.flash * 0.6);
    if (this.opts.weather === "storm") {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashTimer = 5 + Math.random() * 11;
        this.flash = 1;
        this.lightningN++;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 5);
    const flick = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(t * 90)) : 0;
    this.sun.intensity = THREE.MathUtils.lerp(4.2, 0.3, this.night) * (1 - 0.62 * wk);
    this.hemi.intensity = THREE.MathUtils.lerp(0.55, 0.12, this.night) * (1 - 0.25 * wk) + flick * 2.5;
    if (this.water) this.water.material.uniforms.distortionScale.value = 2.8 + 4 * wk;
    const rm = this.rain.lines.material as THREE.LineBasicMaterial;
    rm.opacity = Math.min(0.55, wk * 0.6) * (this.camera.position.y > 0 ? 1 : 0);
    this.rain.lines.visible = rm.opacity > 0.01;
    if (this.rain.lines.visible) {
      const R = 260;
      const H = 220;
      const c = this.controls.target;
      const pos = this.rain.lines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const drops = this.rain.drops;
      const fall = dt * (1.6 + wk);
      const wind = 0.6 * wk;
      for (let i = 0; i < this.rain.n; i++) {
        let y = drops[i * 3 + 1] - fall;
        if (y < 0) y += 1;
        drops[i * 3 + 1] = y;
        const x = c.x + drops[i * 3] * R;
        const z = c.z + drops[i * 3 + 2] * R;
        const yy = Math.max(0, c.y) + y * H;
        const o = i * 6;
        arr[o] = x;
        arr[o + 1] = yy;
        arr[o + 2] = z;
        arr[o + 3] = x - wind * 3;
        arr[o + 4] = yy + 5;
        arr[o + 5] = z;
      }
      pos.needsUpdate = true;
    }

    // X-ray (cutaway open) — automatic in subsurface views.
    const auto = this.mode === "section" || this.mode === "bit" || this.mode === "survey" || this.mode === "subsea" || this.mode === "overview";
    const want = !this.walker && (this.opts.xray ?? auto) ? 1 : 0;
    this.xk += (want - this.xk) * Math.min(1, dt * 3);
    const xk = this.xk;
    const patchMat = this.earth.patch.material as THREE.MeshStandardMaterial;
    patchMat.opacity = 1 - xk;
    this.earth.patch.visible = patchMat.opacity > 0.01;
    const tufts = this.earth.patch.getObjectByName("tufts");
    if (tufts) tufts.visible = patchMat.opacity > 0.7;
    for (const m of this.earth.walls) {
      m.opacity = xk;
      m.visible = xk > 0.01;
    }
    for (const m of this.earth.rock) m.emissiveIntensity = this.night * 0.45;
    for (const m of this.earth.water) m.opacity = xk * 0.28;
    if (this.water) {
      this.water.material.uniforms.uOpen.value = xk;
      // Occlusion treats the sea as a lid only while it is whole.
      this.water.userData.noAO = true;
    }

    // Seismic: acquisition, processing, interpretation.
    const acq = p("acquire");
    const proc = p("process");
    const interp = p("interpret");
    const surveying = s.stage === "survey" && !done("acquire");
    const shots = this.seismic.update(acq, t, dt, surveying);
    this.waves.update(dt, s.task?.id === "acquire" ? shots : [], seabedY(env) - yAt(env, 9500));
    this.earth.faceUnknown.opacity = 1 - (0.35 * acq + 0.45 * proc + 0.2 * interp);
    const petro = p("petro");
    this.earth.fluids.opacity = Math.max(interp * 0.28, (s.wells.length ? 1 : petro) * 0.8);
    const design = p("design");
    const hor = interp * (1 - smooth(design));
    for (const h of this.earth.horizons) {
      h.m.opacity = hor * (h.isRes ? 0.8 : 0.4) * (0.75 + 0.25 * Math.sin(t * 2));
      h.mesh.visible = h.m.opacity > 0.01;
    }
    const cm = this.earth.closure.material as THREE.LineBasicMaterial;
    cm.opacity = Math.max(hor, p("spot") * (1 - smooth(design)));
    this.earth.closure.visible = cm.opacity > 0.01;
    for (const l of this.earth.labels) l.visible = done("interpret");

    // Rig.
    const stringIn = s.stage === "drill" ? !s.task?.id.startsWith("case-") : s.task?.id === "condition" || (s.task?.id === "test" && !done("test"));
    const bitDepth = s.stage === "drill" ? ops.bitDepth : d.depth;
    const casingRun = Boolean(s.task?.id.startsWith("case-"));
    const tripping = ops.tripping || casingRun;
    const racked = s.stage === "drill" ? (stringIn ? clamp01(1 - (bitDepth / wellTD(d)) * 0.85) : 1) : s.stage === "evaluate" || s.stage === "complete" ? 1 : env === "onshore" ? 0 : 0.4;
    const blockFrac = tripping ? Math.abs(Math.sin(t * 2.2)) : d.status === "drilling" ? 1 - (d.depth % 93) / 93 : 0.65;
    const testP = p("test");
    const testOn = s.task?.id === "test";
    const killOn = s.task?.id === "kill";
    const testFlare = testOn ? Math.pow(Math.sin(testP * Math.PI), 0.35) * 1.25 : killOn ? 0.45 : 0;
    const alarm = d.kick || d.losing || d.status === "stuck" || d.status === "fish" || d.status === "shut-in" || Boolean(d.flags.wash) || s.prod.dead;
    this.floorY = this.rig.update({
      t,
      dt,
      night: this.night,
      p,
      done,
      stage: s.stage,
      blockFrac,
      rpm: s.stage === "drill" && d.status !== "stuck" && d.status !== "shut-in" && !tripping ? d.rpm : 0,
      stringIn: stringIn && (s.stage === "drill" || s.stage === "evaluate"),
      alarm,
      testFlare,
      seabedY: seabedY(env),
      slotX: this.slotX(s),
      racked,
      casing: casingRun,
      tripping,
      jar: ops.jar * jarBlow(s.clock),
    });

    // Well on the cross-section.
    const casingTask = s.task?.id.startsWith("case-") ? s.task : null;
    this.well.update({
      t,
      dt,
      floorY: this.floorY,
      stringIn: Boolean(stringIn) && s.task?.id !== "skid",
      depth: d.depth,
      bitDepth,
      section: d.section,
      casingSet: d.casingSet,
      casingRun: casingTask ? { i: Number(casingTask.id.slice(5)), p: p(casingTask.id) } : null,
      conductor: env === "onshore" ? p("conductor") : env === "shallow" ? p("cantilever") : p("riser"),
      rpm: s.stage === "drill" && !tripping ? d.rpm : 0,
      flow: s.stage === "drill" ? (ops.tripping || casingRun ? 0 : d.flow) : s.task?.id === "condition" ? 600 : 0,
      drilling: d.status === "drilling" && s.stage === "drill",
      kick: d.kick && s.stage === "drill",
      losing: d.losing && s.stage === "drill",
      stuck: d.status === "stuck" ? (d.stuckBy === "diff" ? "diff" : "pack") : "",
      shutIn: d.status === "shut-in",
      mw: d.mw,
      cuttings: s.stage === "drill" ? d.cuttings : 0,
      washout: s.stage === "drill" ? d.washout : 0,
      fish: s.stage === "drill" ? ops.fish : null,
      run: s.stage === "drill" ? ops.run : null,
      jar: s.stage === "drill" ? ops.jar * jarBlow(s.clock) : 0,
      tool: this.toolDepth(s),
      tubing: p("tubing"),
      perforate: p("perforate"),
      perforated: done("perforate"),
      production: producing ? { oil: s.prod.oil, wc: s.prod.wc } : testOn ? { oil: testRate(s), wc: 0 } : null,
      plannedPath: p("spot") * (done("case-2") ? 0 : 1) * (0.55 + 0.25 * Math.sin(t * 2.5)),
    });
    this.pads.forEach((v, i) => {
      const w = s.wells[i];
      v.update({ ...IDLE_VIEW, t, dt, floorY: this.floorY, depth: w.depth, production: producing ? { oil: s.prod.oil, wc: s.prod.wc } : null });
    });
    // Paths still open on the pad, shown while the next well is being chosen.
    const choosing = (s.stage === "plan" && done("spot")) || (s.stage === "complete" && done("tree") && !done("rigdown"));
    const open = choosing ? openPlans(s).map((x) => x.id) : [];
    for (const [id, l] of Object.entries(this.options)) {
      const on = open.includes(id as PlanId);
      const hot = this.opts.preview === id || s.nextPlan === id;
      const m = l!.material as THREE.LineDashedMaterial;
      m.opacity = on ? (hot ? 0.8 + 0.2 * Math.sin(t * 5) : 0.35) : 0;
      l!.visible = on;
    }

    // Anchors that follow the string and the casing shoes.
    const bitAt = posAt(d, bitDepth);
    this.bitTag.position.set(bitAt.x, yAt(env, bitAt.tvd), 0);
    const bhaAt = posAt(d, Math.max(0, bitDepth - 300));
    this.bhaTag.position.set(bhaAt.x, yAt(env, bhaAt.tvd), 0);
    this.bitTag.visible = this.bhaTag.visible = Boolean(stringIn) && s.stage !== "survey";
    const shoes = PLANS[d.plan].shoes;
    this.shoeTags.forEach((t, i) => {
      const at = posAt(d, shoes[i]);
      t.position.set(at.x, yAt(env, at.tvd), 0);
      t.visible = d.casingSet > i;
    });
    this.earth.ruler.visible = xk > 0.35 && s.started && this.opts.labels;

    // Water coning toward the perforations late in life.
    const cone = this.earth.coning;
    cone.visible = s.prod.wc > 0.005;
    cone.scale.set(1, Math.max(0.001, clamp01(s.prod.wc * 1.3) * ((RESERVOIR.owc - RESERVOIR.perfBase) * DS + 3)), 1);

    // Facility.
    const env0 = ENVS[env];
    this.facility.update({
      t,
      dt,
      night: this.night,
      seabedY: seabedY(env),
      trees: [
        ...s.wells.map((w) => ({ x: PLANS[w.plan].slotX, k: 1, injector: PLANS[w.plan].role === "injector" })),
        { x: PLANS[d.plan].slotX, k: p("tree"), injector: PLANS[d.plan].role === "injector" },
      ],
      rigged: done("tow"),
      commission: p("commission"),
      online: s.prod.online,
      oil: s.prod.oil,
      gas: s.prod.gas,
      wc: s.prod.wc,
      tankFrac: s.prod.tank / env0.storageBbl,
      offload: s.prod.offload,
      esp: s.prod.esp,
      ended: s.prod.ended,
    });

    // Helicopter and supply boat while the rig or FPSO is manned.
    const rigManned = done("tow") && !done("rigdown");
    const onStream = s.stage === "produce" && done("commission");
    this.traffic.update({
      t,
      dt,
      night: this.night,
      focus: onStream ? this.facility.focus : this.rig.focus(),
      heli: env !== "onshore" && (rigManned || onStream) && this.opts.weather !== "storm",
      psv: env !== "onshore" && rigManned,
    });

    // Water and fog: switch to underwater look below the surface.
    if (this.water) this.water.material.uniforms.time.value += dt * 0.55;
    const under = env !== "onshore" && this.camera.position.y < 0;
    const fog = this.scene.fog as THREE.Fog;
    if (under) {
      fog.color.set(env === "deep" ? "#04202f" : "#0b4655");
      fog.near = 20;
      fog.far = env === "deep" ? 900 : 700;
    } else {
      fog.color.set(this.night > 0.5 ? "#0b0f18" : this.wk > 0.3 ? "#8d969e" : "#b4c2cc");
      fog.near = THREE.MathUtils.lerp(4000, 600, this.wk);
      fog.far = THREE.MathUtils.lerp(18000, 5200, this.wk);
    }
    this.scene.background = under ? fog.color : null;
    this.sky.visible = !under;

    // Camera tween and bit-follow.
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt / tw.dur;
      const k = smooth(tw.t);
      this.camera.position.lerpVectors(tw.from, tw.to, k);
      this.controls.target.lerpVectors(tw.tFrom, tw.tTo, k);
      if (tw.t >= 1) this.tween = null;
    }
    if (this.follow && !this.tween) {
      const [, target] = this.presets(this.mode, s);
      const delta = target.clone().sub(this.follow);
      delta.z = 0;
      if (delta.lengthSq() > 1e-6) {
        const step = delta.multiplyScalar(Math.min(1, dt * 2.5));
        this.camera.position.add(step);
        this.controls.target.add(step);
        this.follow.add(step);
      }
    }
    this.controls.enabled = this.opts.interactive !== false && !this.walker;
    if (this.walker) {
      const wk = this.walker;
      this.tween = null;
      this.follow = null;
      this.controls.autoRotate = false;
      wk.update(dt, true);
      wk.eye(this.camera.position);
      this.camera.rotation.set(wk.pitch, wk.yaw, 0, "YXZ");
      this.controls.target.copy(this.camera.position).add(wk.look3(new THREE.Vector3()).multiplyScalar(6));
      this.aimClock -= dt;
      if (this.aimClock <= 0) {
        this.aimClock = 0.15;
        this.aimed = this.findAim();
      }
    } else if (this.shot) {
      this.tween = null;
      this.follow = null;
      this.controls.autoRotate = false;
      this.camera.position.copy(this.shot.pos);
      this.controls.target.copy(this.shot.target);
      this.camera.lookAt(this.shot.target);
    } else {
      this.controls.autoRotate = (!s.started || this.opts.cinematic) && !this.tween;
      this.controls.autoRotateSpeed = s.started ? 0.25 : 0.35;
      this.controls.update();
    }
    // Keep shadows sharp: the shadow map covers only what the camera is looking at.
    const dist = this.camera.position.distanceTo(this.controls.target);
    const near = this.walker ? 0.06 : this.shot?.near ?? THREE.MathUtils.clamp(dist * 0.015, 0.25, 8);
    if (Math.abs(near - this.camera.near) > near * 0.15) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    const fov = this.walker ? 62 : this.shot?.fov ?? 48;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    // Off-centre projection: shifts the image without turning the camera.
    const lift = this.walker ? 0 : -2 * (this.shot?.lift ?? 0);
    const pm = this.camera.projectionMatrix;
    if (pm.elements[9] !== lift) {
      this.camera.updateProjectionMatrix();
      if (lift) {
        pm.elements[9] = lift;
        this.camera.projectionMatrixInverse.copy(pm).invert();
      }
    }
    const R0 = THREE.MathUtils.clamp(dist * 0.85, 45, 300);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - R0) > R0 * 0.12) {
      cam.left = cam.bottom = -R0;
      cam.right = cam.top = R0;
      cam.updateProjectionMatrix();
      this.sun.shadow.normalBias = R0 * 0.0016;
    }
    const tx = this.sun.target.position;
    const ct = this.controls.target;
    const cell = R0 / 24;
    tx.set(Math.round(ct.x / cell) * cell, Math.max(0, Math.round(ct.y / cell) * cell), Math.round(ct.z / cell) * cell);
    this.sun.position.copy(this.sunDir).multiplyScalar(1000).add(tx);
    // Keep the camera out of the floor of the pit.
    const floor = yAt(env, BOTTOM_FT) + 5;
    if (this.camera.position.y < floor) this.camera.position.y = floor;

    // Camera shake (applied for this frame only).
    this.shakeK = Math.max(0, this.shakeK - dt * 1.8);
    const shake = new THREE.Vector3();
    if (this.shakeK > 0.001) {
      const a = this.shakeK * this.shakeK * 2.2;
      shake.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
      this.camera.position.add(shake);
    }
    // Selection ring: pulses on the chosen item and hides with it.
    const sel = this.sel;
    if (sel && !sel.id.startsWith("fm-") && World.shown(sel.obj)) {
      sel.obj.getWorldPosition(this.ring.position);
      this.ring.visible = true;
      this.ring.scale.setScalar(Math.max(1.6, sel.r * 1.5) * (1 + 0.06 * Math.sin(t * 4.5)));
      this.ring.material.opacity = 0.7 + 0.25 * Math.sin(t * 4.5);
    } else this.ring.visible = false;

    this.scene.updateMatrixWorld();
    this.lights.update(this.controls.target);
    // Paint in big slices: until the scene draws, nothing else on the page waits on these frames.
    const site = this.site!;
    if (!site.painted) site.painted = site.earth.paint(performance.now() + 45);
    if (this.shaders === "cold") {
      this.shaders = "busy";
      void this.post.warm().then(() => {
        this.shaders = "ready";
      });
    }
    const ready = this.ready;
    if (ready) this.draw(dt);
    this.camera.position.sub(shake);
    const showLabels = this.opts.labels && s.started && ready && !this.walker && !this.shot?.near;
    this.labelRenderer.domElement.style.display = showLabels ? "" : "none";
    if (showLabels) {
      // Fade labels by distance before drawing them: plant names from afar, small tools only up close.
      // Labels out of range are hidden outright, so the label renderer skips them.
      const cp = this.camera.position;
      const w = new THREE.Vector3();
      for (const l of this.lod) {
        const own = Boolean(l.userData.own);
        if (!own && !l.visible) continue;
        const dd = l.getWorldPosition(w).distanceTo(cp);
        const range = l.userData.range as number;
        const inner = (l.userData.inner as number | undefined) ?? 0;
        const k = Math.min(clamp01((range - dd) / (range * 0.18)), inner ? clamp01((dd - inner) / (inner * 0.25)) : 1);
        if (own) l.visible = k > 0;
        else if (k <= 0) l.visible = false;
        if (k > 0) {
          const op = k > 0.95 ? "" : k.toFixed(1);
          if (l.userData.op !== op) {
            l.element.style.opacity = op;
            l.userData.op = op;
          }
        }
      }
      this.labelRenderer.render(this.scene, this.camera);
    }
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }

  dispose() {
    this.disposed = true;
    for (const x of this.sites.values()) {
      if (x === this.site) continue;
      disposeTree(x.root);
      x.water?.material.dispose();
    }
    this.walker?.dispose();
    this.unlisten();
    this.resizeObs.disconnect();
    this.controls.dispose();
    disposeTree(this.scene);
    this.water?.material.dispose();
    this.envRT?.dispose();
    this.envSky?.geometry.dispose();
    this.envSky?.material.dispose();
    this.pmrem.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
