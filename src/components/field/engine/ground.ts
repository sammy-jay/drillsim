import * as THREE from "three";
import { rng } from "./kit";

/*
 * Ground and seabed surfaces, coloured from the world position so the cutaway patch and the
 * terrain around it match without a seam and stay sharp at any distance.
 */

const FN = /* glsl */ `
varying vec3 vWp;
float tHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tNoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1,0)), f.x), mix(tHash(i + vec2(0,1)), tHash(i + vec2(1,1)), f.x), f.y);
}
float tFbm(vec2 p){ return tNoise(p) * 0.5 + tNoise(p * 2.03 + 7.1) * 0.3 + tNoise(p * 4.1 + 3.7) * 0.2; }
`;

const SAVANNA = /* glsl */ `
  float big = tFbm(g * 0.0042);
  float mid = tFbm(g * 0.034 + 13.0);
  float small = tNoise(g * 0.42) * f1 + 0.5 * (1.0 - f1);
  float veg = smoothstep(0.4, 0.66, big * 0.62 + mid * 0.42 + (small - 0.5) * 0.22);
  vec3 soil = mix(vec3(0.36, 0.235, 0.125), vec3(0.47, 0.34, 0.2), mid);
  vec3 dry = mix(vec3(0.39, 0.33, 0.15), vec3(0.28, 0.26, 0.1), small);
  vec3 green = mix(vec3(0.15, 0.19, 0.055), vec3(0.23, 0.25, 0.08), mid);
  vec3 col = mix(soil, dry, smoothstep(0.3, 0.58, mid * 0.65 + small * 0.4));
  col = mix(col, green, veg * 0.8);
  float tuft = smoothstep(0.6, 0.78, tNoise(g * 1.9)) * f2;
  col = mix(col, green * 0.85, tuft * 0.5);
`;
const SEABED = /* glsl */ `
  float mid = tFbm(g * 0.03);
  float small = tNoise(g * 0.4) * f1 + 0.5 * (1.0 - f1);
  vec3 col = SEA_COLOR * (0.72 + mid * 0.45 + (small - 0.5) * 0.18);
`;

export function groundMaterial(kind: "savanna" | "shelf" | "deep", opts: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.98, metalness: 0, envMapIntensity: 0.5, ...opts });
  const body = kind === "savanna" ? SAVANNA : SEABED.replace("SEA_COLOR", kind === "deep" ? "vec3(0.2, 0.2, 0.165)" : "vec3(0.47, 0.41, 0.28)");
  // Seabed sand has current ripples; dry land has clods.
  const height = kind === "savanna" ? "tNoise(p * 1.3) * 0.5 + tNoise(p * 5.0) * 0.25" : "sin(p.x * 2.6 + tNoise(p * 0.35) * 7.0) * 0.22 + tNoise(p * 3.0) * 0.2";
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${FN}\nfloat tHeight(vec2 p){ return ${height}; }`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  vec2 g = vWp.xz;
  float px = length(fwidth(g));
  float f1 = 1.0 - smoothstep(0.5, 2.5, px);
  float f2 = 1.0 - smoothstep(0.12, 0.6, px);
  float f3 = 1.0 - smoothstep(0.03, 0.16, px);
  ${body}
  col *= 1.0 + (tNoise(g * 2.3) - 0.5) * 0.4 * f2 + (tNoise(g * 11.0) - 0.5) * 0.45 * f3;
  diffuseColor.rgb = col;
}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{
  vec2 g = vWp.xz;
  float k = 1.0 - smoothstep(0.08, 0.5, length(fwidth(g)));
  if (k > 0.01) {
    float h0 = tHeight(g);
    vec3 d = vec3(h0 - tHeight(g + vec2(0.12, 0.0)), 0.0, h0 - tHeight(g + vec2(0.0, 0.12)));
    normal = normalize(normal + mat3(viewMatrix) * d * 2.6 * k);
  }
}`,
      );
  };
  m.customProgramCacheKey = () => `ground-${kind}`;
  return m;
}

/* ------------------------------------------------------------------ */
/* Grass, shrubs and rocks                                             */
/* ------------------------------------------------------------------ */

let grassTex: THREE.Texture | null = null;
function grassTexture() {
  if (grassTex) return grassTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const x = c.getContext("2d")!;
  const r = rng(21);
  for (let i = 0; i < 90; i++) {
    const bx = 14 + r() * 100;
    const lean = (bx - 64) * 0.35 + (r() - 0.5) * 22;
    const h = 22 + r() * 40;
    const v = r();
    x.strokeStyle = `rgb(${120 + v * 70},${112 + v * 55},${48 + v * 40})`;
    x.lineWidth = 0.8 + r() * 1.5;
    x.beginPath();
    x.moveTo(bx, 64);
    x.quadraticCurveTo(bx + lean * 0.3, 64 - h * 0.6, bx + lean, 64 - h);
    x.stroke();
  }
  grassTex = new THREE.CanvasTexture(c);
  grassTex.colorSpace = THREE.SRGBColorSpace;
  return grassTex;
}

/** Scatter low vegetation and stones where `ok` allows it. */
export function scatter(seed: number, n: number, box: { x0: number; x1: number; z0: number; z1: number }, ok: (x: number, z: number) => boolean) {
  const g = new THREE.Group();
  const r = rng(seed);
  const blade = new THREE.PlaneGeometry(1.5, 0.75);
  blade.translate(0, 0.36, 0);
  // Lit from above like the ground, so the cards do not flash dark and bright as they turn.
  const nor = blade.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
  const b2 = blade.clone().rotateY(Math.PI / 2);
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  grassMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  const grass = [new THREE.InstancedMesh(blade, grassMat, n), new THREE.InstancedMesh(b2, grassMat, n)];
  const shrubN = Math.round(n / 14);
  const rockN = Math.round(n / 9);
  const shrub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: "#5d6a35", roughness: 1, flatShading: true }), shrubN);
  const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), new THREE.MeshStandardMaterial({ color: "#8a7a66", roughness: 1, flatShading: true }), rockN);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  const spot = () => {
    for (let k = 0; k < 30; k++) {
      const x = box.x0 + r() * (box.x1 - box.x0);
      const z = box.z0 + r() * (box.z1 - box.z0);
      if (ok(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(0, -50, 0);
  };
  for (let i = 0; i < n; i++) {
    const s = 0.5 + r() * 0.9;
    m4.compose(spot(), q.setFromAxisAngle(up, r() * Math.PI), new THREE.Vector3(s, s * (0.7 + r() * 0.5), s));
    tint.setHSL(0.13 + r() * 0.07, 0.35, 0.5 + r() * 0.28);
    for (const mesh of grass) {
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, tint);
    }
  }
  for (let i = 0; i < shrubN; i++) {
    const s = 0.5 + r() * 1.1;
    const p = spot();
    p.y += s * 0.35;
    m4.compose(p, q.setFromAxisAngle(up, r() * 6), new THREE.Vector3(s * (0.8 + r() * 0.5), s * 0.75, s));
    shrub.setMatrixAt(i, m4);
    shrub.setColorAt(i, tint.setHSL(0.17 + r() * 0.08, 0.35, 0.45 + r() * 0.25));
  }
  for (let i = 0; i < rockN; i++) {
    const s = 0.3 + r() * r() * 2;
    m4.compose(spot(), q.setFromAxisAngle(up, r() * 6), new THREE.Vector3(s, s * 0.6, s * 1.2));
    rock.setMatrixAt(i, m4);
  }
  shrub.castShadow = rock.castShadow = true;
  for (const o of [...grass, shrub, rock]) {
    o.receiveShadow = true;
    g.add(o);
  }
  for (const o of grass) o.userData.noAO = true;
  return g;
}
