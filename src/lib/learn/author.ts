/* Compact authoring helpers for lesson content. */
import type { Block, FigureId, Question } from "./types";

export const p = (text: string): Block => ({ t: "p", text });
export const h = (text: string): Block => ({ t: "h", text });
export const ul = (items: string[]): Block => ({ t: "list", items });
export const ol = (items: string[]): Block => ({ t: "list", items, ordered: true });
export const eq = (e: string, where?: [string, string][], note?: string): Block => ({ t: "eq", eq: e, where, note });
export const ex = (title: string, given: string[], steps: string[], answer: string): Block => ({ t: "example", title, given, steps, answer });
export const field = (text: string, title = "In the field"): Block => ({ t: "callout", tone: "field", title, text });
export const tip = (text: string, title = "Tip"): Block => ({ t: "callout", tone: "tip", title, text });
export const warn = (text: string, title = "Watch out"): Block => ({ t: "callout", tone: "warn", title, text });
export const key = (text: string, title = "Key idea"): Block => ({ t: "callout", tone: "key", title, text });
export const table = (head: string[], rows: string[][], caption?: string): Block => ({ t: "table", head, rows, caption });
export const fig = (f: FigureId, caption: string): Block => ({ t: "figure", fig: f, caption });
export const mistake = (text: string, title = "Common mistake"): Block => ({ t: "callout", tone: "mistake", title, text });
export const terms = (items: [string, string][]): Block => ({ t: "terms", items });
export const check = (q: Question): Block => ({ t: "check", q });

function hash(s: string) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return x >>> 0;
}

/**
 * Multiple choice. Write the correct option FIRST; options are shuffled
 * deterministically (stable between server and browser) so the answer position varies.
 */
export function mc(q: string, options: string[], why: string): Question {
  const correct = options[0];
  let seed = hash(q);
  const arr = [...options];
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { kind: "mc", q, options: arr, answer: arr.indexOf(correct), why };
}

/**
 * Numeric answer with absolute tolerance. The tolerance is never tighter than 0.5 % of the answer,
 * so rounding an intermediate value (a buoyancy factor of 0.85, an ECD to one decimal) still
 * passes, while a real mistake, such as not rounding a kill mud weight up, does not.
 */
export function num(q: string, answer: number, tolerance: number, unit: string, why: string): Question {
  return { kind: "num", q, answer, tolerance: Math.max(tolerance, Math.abs(answer) * 0.005), unit, why };
}
