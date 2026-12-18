import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import { Sky } from "three/addons/objects/Sky.js";
import { Water } from "three/addons/objects/Water.js";
import { ENVS, RESERVOIR, SECTIONS, TD, progressOf, testRate, type Env, type FieldState, type ViewId } from "@/lib/field/model";
import { BOTTOM_FT, DS, HALF, PIT, WellVisual, buildEarth, oceanGeometry, seabedY, yAt, type Earth } from "./earth";
import { Wavefronts, makeJackup, makeLandRig, makeSeismic, makeSemisub, type Rig, type Seismic } from "./rigs";
import { makeEPF, makeOffshoreFacility, type Facility } from "./facilities";
import { clamp01, disposeTree, smooth } from "./kit";

export type CameraId = ViewId | "bit";

export type WorldOptions = {
  /** null = automatic (follows the story). */
  xray: boolean | null;
  night: boolean;
  labels: boolean;
};

type Tween = { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number; dur: number };

function waterNormals() {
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
      const n = new THREE.Vector3(-dx * 0.09, -dy * 0.09, 1).normalize();
      const i = (y * N + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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
  readonly env: Env;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sky: Sky;
  private skyScene = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envNight = -1;
  private sun = new THREE.DirectionalLight("#fff4e0", 3);
  private hemi = new THREE.HemisphereLight("#cfe3ff", "#6b5a40", 1.1);
  private starField: THREE.Points;
  private water: Water | null = null;
  private seaPatch: THREE.Mesh | null = null;
  private earth: Earth;
  private well: WellVisual;
  private rig: Rig;
  private seismic: Seismic;
  private waves = new Wavefronts();
  private facility: Facility;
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
  opts: WorldOptions = { xray: null, night: false, labels: true };

  constructor(container: HTMLElement, env: Env) {
    this.env = env;
    this.container = container;
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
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
    this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.starField = stars();
    this.scene.add(this.starField);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -300;
    sc.right = sc.top = 300;
    sc.near = 10;
    sc.far = 2200;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.sun.target.position.set(40, 0, -40);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.Fog("#b4c2cc", 4000, 18000);

    // Earth, well, rig, survey gear and production facility.
    this.earth = buildEarth(env);
    this.scene.add(this.earth.group);
    this.well = new WellVisual(env);
    this.scene.add(this.well.group);
    this.rig = env === "onshore" ? makeLandRig() : env === "shallow" ? makeJackup() : makeSemisub();
    this.scene.add(this.rig.root, this.rig.world);
    this.seismic = makeSeismic(env !== "onshore");
    this.scene.add(this.seismic.group, this.waves.group);
    this.facility = env === "onshore" ? makeEPF() : makeOffshoreFacility(env);
    this.scene.add(this.facility.group);

    if (env !== "onshore") {
      this.water = new Water(oceanGeometry(), {
        textureWidth: 512,
        textureHeight: 512,
        waterNormals: waterNormals(),
        sunDirection: new THREE.Vector3(),
        sunColor: 0xffffff,
        waterColor: env === "deep" ? 0x062f45 : 0x0d4a58,
        distortionScale: 2.8,
        fog: true,
      });
      this.water.rotation.x = -Math.PI / 2;
      this.water.material.uniforms.size.value = 3;
      this.scene.add(this.water);
      const pg = new THREE.PlaneGeometry(2 * HALF, PIT);
      pg.rotateX(-Math.PI / 2);
      pg.translate(0, 0, PIT / 2);
      this.seaPatch = new THREE.Mesh(
        pg,
        new THREE.MeshStandardMaterial({ color: env === "deep" ? "#0a3a55" : "#14566a", metalness: 0.2, roughness: 0.12, transparent: true, opacity: 0.92, depthWrite: false }),
      );
      this.seaPatch.position.y = 0.05;
      this.scene.add(this.seaPatch);
    }

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.applySky(0);
  }

  get stats() {
    return { ms: this.frameMs };
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  private applySky(night: number) {
    const elev = THREE.MathUtils.lerp(32, -7, night);
    const azim = 205;
    const phi = THREE.MathUtils.degToRad(90 - elev);
    const theta = THREE.MathUtils.degToRad(azim);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(sunDir);
    this.sun.position.copy(sunDir).multiplyScalar(1200).add(this.sun.target.position);
    if (night > 0.6) this.sun.position.set(400, 900, 300);
    this.sun.intensity = THREE.MathUtils.lerp(2.4, 0.16, night);
    this.sun.color.set(night > 0.6 ? "#9fb4ff" : "#fff1dc");
    this.hemi.intensity = THREE.MathUtils.lerp(0.7, 0.1, night);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.6, 0.95, night);
    (this.starField.material as THREE.PointsMaterial).opacity = smooth((night - 0.5) * 2);
    if (this.water) {
      this.water.material.uniforms.sunDirection.value.copy(sunDir).normalize();
      this.water.material.uniforms.sunColor.value.set(night > 0.5 ? "#203050" : "#ffffff");
    }
    // Reflections for metal: regenerate the sky environment map when the light changes.
    if (Math.abs(night - this.envNight) > 0.12 || this.envNight < 0) {
      this.envNight = night;
      this.skyScene.clear();
      const s = new Sky();
      s.scale.setScalar(1000);
      s.material.uniforms.sunPosition.value.copy(sunDir);
      s.material.uniforms.turbidity.value = 3.2;
      s.material.uniforms.rayleigh.value = 1.1;
      this.skyScene.add(s);
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.skyScene);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = THREE.MathUtils.lerp(0.4, 0.05, night);
      s.geometry.dispose();
      s.material.dispose();
    }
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
        return [rf.clone().add(new THREE.Vector3(58, 16, 78)), rf.clone().add(new THREE.Vector3(0, 14, 0))];
      case "section": {
        const y = yAt(this.env, this.focusDepth(s));
        return [new THREE.Vector3(70, y + 40, 230), new THREE.Vector3(0, y, 0)];
      }
      case "bit": {
        const y = yAt(this.env, this.focusDepth(s));
        return [new THREE.Vector3(18, y + 6, 46), new THREE.Vector3(0, y, 0)];
      }
      case "facility": {
        const f = this.facility.focus;
        return this.env === "onshore"
          ? [f.clone().add(new THREE.Vector3(-110, 70, 150)), f.clone()]
          : [f.clone().add(new THREE.Vector3(-260, 120, 330)), f.clone()];
      }
      case "subsea":
        return this.env === "onshore"
          ? [new THREE.Vector3(20, 4, 30), new THREE.Vector3(0, -6, 0)]
          : [new THREE.Vector3(36, top + 18, 54), new THREE.Vector3(0, top + 6, 0)];
    }
  }

  private focusDepth(s: FieldState) {
    if (s.task?.id === "logs") return this.toolDepth(s) ?? s.drill.depth;
    if (s.stage === "complete" || s.stage === "produce") return (RESERVOIR.top + RESERVOIR.base) / 2;
    if (s.stage === "evaluate") return RESERVOIR.top + 200;
    if (s.stage === "plan" || s.stage === "survey") return 6000;
    return Math.max(300, this.bitDepth(s));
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

  get cameraMode() {
    return this.mode;
  }

  /* ---------------------------- state → scene ---------------------------- */

  private bitDepth(s: FieldState) {
    const d = s.drill;
    const tr = s.task?.id === "trip" ? progressOf(s, "trip") : 0;
    if (tr > 0 && tr < 1) return d.depth * Math.abs(1 - 2 * tr);
    return d.depth;
  }

  private toolDepth(s: FieldState) {
    if (s.task?.id !== "logs") return null;
    const p = progressOf(s, "logs");
    const shoe = SECTIONS[1].to;
    return p < 0.3 ? (TD * p) / 0.3 : TD - ((TD - shoe) * (p - 0.3)) / 0.7;
  }

  update(s: FieldState, realDt: number) {
    const t0 = performance.now();
    const dt = Math.min(realDt, 0.1);
    this.t += dt;
    const t = this.t;
    const env = this.env;
    const p = (id: string) => progressOf(s, id);
    const done = (id: string) => Boolean(s.done[id]);
    const d = s.drill;

    if (s.view.n !== this.lastViewN) {
      const first = this.lastViewN < 0;
      this.lastViewN = s.view.n;
      this.goTo(s.view.id, s, first);
    }

    // Day / night.
    const nightTarget = this.opts.night ? 1 : 0;
    if (Math.abs(this.night - nightTarget) > 0.001) {
      this.night += Math.sign(nightTarget - this.night) * Math.min(Math.abs(nightTarget - this.night), dt * 0.6);
      this.applySky(this.night);
    }
    this.sky.material.uniforms.time.value = t;

    // X-ray (cutaway open) — automatic in subsurface views.
    const auto = this.mode === "section" || this.mode === "bit" || this.mode === "survey" || this.mode === "subsea" || this.mode === "overview";
    const want = (this.opts.xray ?? auto) ? 1 : 0;
    this.xk += (want - this.xk) * Math.min(1, dt * 3);
    const xk = this.xk;
    const patchMat = this.earth.patch.material as THREE.MeshStandardMaterial;
    patchMat.opacity = 1 - xk;
    this.earth.patch.visible = patchMat.opacity > 0.01;
    for (const m of this.earth.walls) {
      m.opacity = xk;
      m.visible = xk > 0.01;
    }
    for (const m of this.earth.rock) m.emissiveIntensity = this.night * 0.45;
    for (const m of this.earth.water) m.opacity = xk * 0.28;
    if (this.seaPatch) {
      const m = this.seaPatch.material as THREE.MeshStandardMaterial;
      m.opacity = (1 - xk) * 0.92;
      this.seaPatch.visible = m.opacity > 0.01;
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
    this.earth.fluids.opacity = Math.max(interp * 0.28, petro * 0.85);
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
    const bitDepth = s.stage === "drill" ? this.bitDepth(s) : d.depth;
    const tripping = s.task?.id === "trip";
    const blockFrac = tripping ? Math.abs(Math.sin(t * 2.2)) : d.status === "drilling" ? 1 - (d.depth % 93) / 93 : 0.65;
    const testP = p("test");
    const testOn = s.task?.id === "test";
    const killOn = s.task?.id === "kill";
    const testFlare = testOn ? Math.pow(Math.sin(testP * Math.PI), 0.35) * 1.25 : killOn ? 0.45 : 0;
    const alarm = d.kick || d.losing || d.status === "stuck" || d.status === "shut-in" || s.prod.dead;
    this.floorY = this.rig.update({
      t,
      dt,
      night: this.night,
      p,
      done,
      stage: s.stage,
      blockFrac,
      rpm: s.stage === "drill" && d.status !== "stuck" && d.status !== "shut-in" ? d.rpm : 0,
      stringIn: stringIn && (s.stage === "drill" || s.stage === "evaluate"),
      alarm,
      testFlare,
      seabedY: seabedY(env),
    });

    // Well on the cross-section.
    const casingTask = s.task?.id.startsWith("case-") ? s.task : null;
    const producing = s.stage === "produce" && s.prod.online;
    this.well.update({
      env,
      t,
      dt,
      floorY: this.floorY,
      stringIn: Boolean(stringIn),
      depth: d.depth,
      bitDepth,
      section: d.section,
      casingSet: d.casingSet,
      casingRun: casingTask ? { i: Number(casingTask.id.slice(5)), p: p(casingTask.id) } : null,
      conductor: env === "onshore" ? p("conductor") : env === "shallow" ? p("cantilever") : p("riser"),
      rpm: s.stage === "drill" ? d.rpm : 0,
      flow: s.stage === "drill" ? d.flow : s.task?.id === "condition" ? 600 : 0,
      drilling: d.status === "drilling" && s.stage === "drill",
      kick: d.kick && s.stage === "drill",
      losing: d.losing && s.stage === "drill",
      stuck: d.status === "stuck",
      shutIn: d.status === "shut-in",
      mw: d.mw,
      tool: this.toolDepth(s),
      tubing: p("tubing"),
      perforate: p("perforate"),
      perforated: done("perforate"),
      production: producing ? { oil: s.prod.oil, wc: s.prod.wc } : testOn ? { oil: testRate(s), wc: 0 } : null,
      plannedPath: p("spot") * (done("case-2") ? 0 : 1) * (0.55 + 0.25 * Math.sin(t * 2.5)),
    });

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
      tree: p("tree"),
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

    // Water and fog: switch to underwater look below the surface.
    if (this.water) this.water.material.uniforms.time.value += dt * 0.55;
    const under = env !== "onshore" && this.camera.position.y < 0;
    const fog = this.scene.fog as THREE.Fog;
    if (under) {
      fog.color.set(env === "deep" ? "#04202f" : "#0b4655");
      fog.near = 20;
      fog.far = env === "deep" ? 900 : 700;
    } else {
      fog.color.set(this.night > 0.5 ? "#0b0f18" : "#b4c2cc");
      fog.near = 4000;
      fog.far = 18000;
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
      delta.x = delta.z = 0;
      if (delta.lengthSq() > 1e-6) {
        const step = delta.multiplyScalar(Math.min(1, dt * 2.5));
        this.camera.position.add(step);
        this.controls.target.add(step);
        this.follow.add(step);
      }
    }
    this.controls.autoRotate = !s.started && !this.tween;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.update();
    // Keep the camera out of the floor of the pit.
    const floor = yAt(env, BOTTOM_FT) + 5;
    if (this.camera.position.y < floor) this.camera.position.y = floor;

    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.domElement.style.display = this.opts.labels ? "" : "none";
    if (this.opts.labels) this.labelRenderer.render(this.scene, this.camera);
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }

  dispose() {
    this.resizeObs.disconnect();
    this.controls.dispose();
    disposeTree(this.scene);
    this.water?.material.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }
}
