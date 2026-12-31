import { FORMATIONS, RESERVOIR, horizonDepth } from "@/lib/field/model";
import { FT_U } from "@/lib/field/wells";

/*
 * The painted geology on the cutaway walls. Pure number crunching with no three.js or DOM, so
 * the same code runs in a Web Worker (the usual case) or, as a fallback, a slice at a time on
 * the page's own thread.
 */

/** Scene units per foot below the mudline. */
export const DS = FT_U;
/** Half the width of the cutaway pit, and its depth towards the camera (scene units). */
export const HALF = 320;
export const PIT = 320;
export const BOTTOM_FT = 10600;

export type SectionKind = "face" | "side" | "front";

/** Canvas sizes, and the horizontal distance from the crest for each pixel column. */
export const SECTIONS: Record<SectionKind, { w: number; h: number; r: (col: number) => number }> = {
  face: { w: 2048, h: 1088, r: (col) => Math.abs((col / 2047) * 2 * HALF - HALF) },
  side: { w: 512, h: 544, r: (col) => Math.hypot(HALF, (col / 511) * PIT) },
  front: { w: 1024, h: 544, r: (col) => Math.hypot((col / 1023) * 2 * HALF - HALF, PIT) },
};

/** Rock colour, reservoir fluids (both RGBA, top row first) and lithology weights (rows bottom-up). */
export type SectionPixels = { rock: Uint8ClampedArray; fluids: Uint8ClampedArray; lith: Uint8Array };

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Fractal value noise, roughly 0..1. */
export function fbm(x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/** The murky "not yet imaged" overlay for the rock face, as RGBA rows from the top (text added on top later). */
export const UNKNOWN = { w: 512, h: 272 };
export function unknownRows(px: Uint8ClampedArray, y0: number, y1: number) {
  const { w } = UNKNOWN;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < w; x++) {
      const v = 30 + fbm(x * 0.02, y * 0.08) * 50 + hash(x, y) * 30 + Math.sin(y * 0.6 + fbm(x * 0.01, y * 0.01) * 8) * 10;
      const i = (y * w + x) * 4;
      px[i] = v * 0.85;
      px[i + 1] = v * 0.9;
      px[i + 2] = v;
      px[i + 3] = 255;
    }
}

/** Smooth tiling noise table: painting the section needs millions of samples. */
const NT = 256;
let table: Float32Array | null = null;
function noiseTable() {
  if (table) return table;
  const t = new Float32Array(NT * NT);
  // Each octave's lattice of random values, worked out once (the same values, far fewer sines).
  const lattice: Float64Array[] = [];
  for (let o = 0, f = 8; o < 4; o++, f *= 2) {
    const l = new Float64Array(f * f);
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) l[j * f + i] = hash(i + o * 37, j + o * 91);
    lattice.push(l);
  }
  for (let y = 0; y < NT; y++)
    for (let x = 0; x < NT; x++) {
      let s = 0;
      let amp = 0.5;
      for (let o = 0, f = 8; o < 4; o++, f *= 2, amp *= 0.5) {
        const l = lattice[o];
        const u = (x / NT) * f;
        const v = (y / NT) * f;
        const xi = Math.floor(u);
        const yi = Math.floor(v);
        const a = u - xi;
        const b = v - yi;
        const x0 = xi % f;
        const x1 = (xi + 1) % f;
        const y0 = (yi % f) * f;
        const y1 = ((yi + 1) % f) * f;
        const sx = a * a * (3 - 2 * a);
        const sy = b * b * (3 - 2 * b);
        s += amp * ((l[y0 + x0] * (1 - sx) + l[y0 + x1] * sx) * (1 - sy) + (l[y1 + x0] * (1 - sx) + l[y1 + x1] * sx) * sy);
      }
      t[y * NT + x] = s / 0.9375;
    }
  table = t;
  return t;
}

/** White noise from integer pixel coordinates: far cheaper than `hash` for per-pixel grain. */
function grain(x: number, y: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(x: number, lo: number, hi: number) {
  if (x <= lo) return 0;
  if (x >= hi) return 1;
  const t = (x - lo) / (hi - lo);
  return t * t * (3 - 2 * t);
}

/**
 * A painter for one section, or for the strip of its columns from `x0` up to `x1` (columns
 * don't depend on each other, so strips can be painted side by side). The buffers are the
 * strip's width. `step(deadline)` paints columns until `performance.now()` passes the deadline
 * and returns true once every column is done (pass Infinity to paint it all).
 */
export function sectionPainter(kind: SectionKind, onshore: boolean, x0 = 0, x1 = SECTIONS[kind].w) {
  const { w: W, h: H, r: rAt } = SECTIONS[kind];
  const SW = x1 - x0;
  const px = new Uint8ClampedArray(SW * H * 4);
  const fpx = new Uint8ClampedArray(SW * H * 4);
  const cols = FORMATIONS.map((f) => rgb(f.color));
  // Lithology weights per pixel (clay, shale, sand, lime) for the close-up shader. Rows bottom-up.
  const lith = new Uint8Array(SW * H * 4);
  const LCH: Record<string, number> = { clay: 0, shale: 1, sand: 2, lime: 3 };
  const chan = FORMATIONS.map((f) => LCH[f.lith]);
  const soil = rgb(onshore ? "#3e2b1d" : "#4d5446");
  const ochre = rgb(onshore ? "#b9773e" : "#7a7a62");
  const tops = new Float32Array(FORMATIONS.length);
  const T = noiseTable();
  const n = (x: number, y: number) => T[((y | 0) & (NT - 1)) * NT + ((x | 0) & (NT - 1))];
  // Smoothly interpolated version for the broad shapes.
  const nb = (x: number, y: number) => {
    const a = x - Math.floor(x);
    const b = y - Math.floor(y);
    return (n(x, y) * (1 - a) + n(x + 1, y) * a) * (1 - b) + (n(x, y + 1) * (1 - a) + n(x + 1, y + 1) * a) * b;
  };
  const ftPx = BOTTOM_FT / H;
  // Everything is drawn in feet relative to the top of each layer, so bedding follows the fold.
  const across = (2 * HALF) / DS / W;

  const column = (x: number) => {
    const r = rAt(x);
    const xf = x * across;
    for (let k = 0; k < FORMATIONS.length; k++) tops[k] = FORMATIONS[k].top === 0 ? 0 : horizonDepth(FORMATIONS[k].top, r);
    let k = 0;
    for (let y = 0; y < H; y++) {
      const d = y * ftPx;
      while (k < FORMATIONS.length - 1 && d >= tops[k + 1]) k++;
      const f = FORMATIONS[k];
      const u = d - tops[k];
      const i = (y * SW + x - x0) * 4;
      // Broad beds tens to hundreds of feet thick, then thin laminae.
      const bed = nb(xf * 0.004, u * 0.085 + k * 50);
      const thin = n(xf * 0.012 + 90, u * 0.42);
      const blot = nb(xf * 0.045, u * 0.13 + 130);
      let v: number;
      let warm = 0;
      if (f.lith === "shale") v = 0.72 + bed * 0.36 + (thin - 0.5) * 0.5;
      else if (f.lith === "sand") {
        // Cross-bedded sandstone with rusty bands.
        const cross = n(xf * 0.03 + u * 0.12, u * 0.34 - xf * 0.012);
        v = 0.78 + bed * 0.26 + (cross - 0.5) * 0.3 + (blot - 0.5) * 0.14;
        warm = Math.max(0, bed - 0.58) * 1.5;
      } else if (f.lith === "lime") {
        // Massive pale beds split by thin marl partings and the odd vug.
        const q = (u / 170 + blot * 0.5 + bed * 0.8) % 1;
        const parting = q < 0.06 ? 0.2 * (1 - q / 0.06) : 0;
        v = 0.86 + blot * 0.24 + (thin - 0.5) * 0.14 - parting;
      } else {
        v = 0.72 + blot * 0.42 + (bed - 0.5) * 0.3;
        warm = Math.max(0, blot - 0.55) * 0.8;
      }
      const edge = k > 0 && u < 26 ? 0.8 + (u / 26) * 0.2 : 1;
      // Compaction: rock darkens and tightens with depth.
      v *= edge * (0.97 + grain(x, y) * 0.06) * (1 - 0.17 * (d / BOTTOM_FT));
      let [cr, cg, cb] = cols[k];
      if (k > 0 && u < ftPx) {
        // Blend the first pixel of a layer with the one above, and ink the contact.
        const w = u / ftPx;
        const [pr, pg, pb] = cols[k - 1];
        cr = cr * w + pr * (1 - w);
        cg = cg * w + pg * (1 - w);
        cb = cb * w + pb * (1 - w);
        v *= 0.58 + 0.2 * w;
      } else if (k > 0 && u < ftPx * 2.2) v *= 0.9;
      if (k === 0) {
        // Topsoil with roots over a weathered, oxidised zone.
        const wob = (nb(xf * 0.02, 3) - 0.5) * 22;
        const ts = 34 + wob;
        if (d < ts) {
          const root = n(xf * 0.3, d * 0.9) > 0.72 ? 0.75 : 1;
          const t = d / ts;
          [cr, cg, cb] = [soil[0] * (1 - t * 0.4) + cr * t * 0.4, soil[1] * (1 - t * 0.4) + cg * t * 0.4, soil[2] * (1 - t * 0.4) + cb * t * 0.4];
          v = (0.85 + blot * 0.3) * root;
        } else if (d < 190 + wob * 2) {
          const t = smoothstep(d, ts, 190 + wob * 2);
          const a = (1 - t) * 0.55;
          cr = cr * (1 - a) + ochre[0] * a;
          cg = cg * (1 - a) + ochre[1] * a;
          cb = cb * (1 - a) + ochre[2] * a;
        }
      }
      const li = ((H - 1 - y) * SW + x - x0) * 4;
      lith[li + chan[k]] = 255;
      px[i] = cr * v * (1 + warm * 0.25);
      px[i + 1] = cg * v * (1 - warm * 0.1);
      px[i + 2] = cb * v * (1 - warm * 0.35);
      px[i + 3] = 255;

      if (f.id === "reservoir") {
        // Gas over oil over water; fluids fill the pores unevenly.
        const gas = d < RESERVOIR.goc;
        const oil = !gas && d < RESERVOIR.owc;
        const contact = Math.abs(d - RESERVOIR.owc) < 9 || Math.abs(d - RESERVOIR.goc) < 9;
        fpx[i] = gas ? 255 : oil ? 40 : 60;
        fpx[i + 1] = gas ? 92 : oil ? 200 : 140;
        fpx[i + 2] = gas ? 60 : oil ? 90 : 255;
        fpx[i + 3] = (contact ? 235 : gas ? 165 : oil ? 160 : 48) * (0.75 + blot * 0.5);
      }
    }
  };

  let x = x0;
  const pixels: SectionPixels = { rock: px, fluids: fpx, lith };
  return {
    w: SW,
    h: H,
    pixels,
    step(deadline: number) {
      while (x < x1) {
        column(x++);
        if ((x & 7) === 0 && performance.now() > deadline) return x >= x1;
      }
      return true;
    },
  };
}
