/*
 * Reading well files a user brings from the field or the office:
 *   - survey listings (MD / Inc / Azi, with optional TVD and coordinates)
 *   - casing tallies or schematics (name, shoe depth, OD, hole size)
 *   - formation tops (name, depth)
 *   - LAS 1.2 / 2.0 well logs
 * Tabular files may be CSV, TSV, semicolon or space separated, with or without a header.
 * Everything is converted to feet and inches, the units the rest of the app works in.
 */

import { parseSurveyText, type PlotRow } from "@/lib/calc/surveyData";

export type CasingRow = { label: string; shoe: string; od: string; hole: string };
export type TopRow = { name: string; tvd: string };
export type TableKind = "survey" | "casing" | "tops";
export type FileKind = TableKind | "las";

export type LogCurve = { mnem: string; unit: string; desc: string; values: (number | null)[] };

export type LogSet = {
  /** File name it came from. */
  source: string;
  well: string;
  company?: string;
  field?: string;
  /** Measured depth of each sample, ft. */
  depth: number[];
  curves: LogCurve[];
  /** Samples in the file, before thinning for display. */
  originalSamples: number;
  importedAt: string;
};

export type Imported =
  | { kind: "survey"; rows: PlotRow[]; notes: string[] }
  | { kind: "casing"; rows: CasingRow[]; notes: string[] }
  | { kind: "tops"; rows: TopRow[]; basis: "tvd" | "md"; notes: string[] }
  | { kind: "las"; logs: LogSet; notes: string[] };

export type ImportOutcome = Imported | { kind: "error"; message: string };

export const FT_PER_M = 3.28084;
/** Display samples kept per log, and curves kept per file: enough for a crisp plot, small enough to sync. */
const MAX_SAMPLES = 1500;
const MAX_CURVES = 10;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const num = (s: string | undefined) => {
  if (s === undefined) return NaN;
  const t = s.trim().replace(/^"|"$/g, "");
  if (!t) return NaN;
  const v = Number(t.replace(/,/g, ""));
  return Number.isFinite(v) ? v : NaN;
};

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

function delimiterOf(lines: string[]): string | null {
  const sample = lines.slice(0, 30);
  if (sample.some((l) => l.includes("\t"))) return "\t";
  if (sample.some((l) => l.includes(";"))) return ";";
  if (sample.some((l) => /,\s*\S/.test(l))) return ",";
  return null;
}

/** Split one line, honouring quotes (so `"13-3/8"" surface"` stays one cell). */
function splitLine(line: string, delim: string | null): string[] {
  if (delim === null) return line.trim().split(/\s+/);
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function tableOf(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\uFEFF/, ""))
    .filter((l) => l.trim() && !/^\s*#/.test(l));
  const delim = delimiterOf(lines);
  const rows = lines.map((l) => splitLine(l, delim));
  // A header has words and no numbers (casing rows have both: `"13-3/8"" surface",1500,…`).
  const isHeader = (r: string[]) => r.some((c) => /[a-z]/i.test(c)) && !r.some((c) => Number.isFinite(num(c)) || isSize(c));
  // Headers: the first row with words, as long as rows of numbers follow it.
  let header: string[] | null = null;
  let start = 0;
  if (rows[0] && isHeader(rows[0]) && rows.slice(1).some((r) => r.some((c) => Number.isFinite(num(c)) || isSize(c)))) {
    header = rows[0];
    start = 1;
    // A units row such as "ft  deg  deg" or "(m) (°)".
    if (rows[1] && rows[1].every((c) => !Number.isFinite(num(c)))) {
      header = header.map((h, i) => `${h} ${rows[1][i] ?? ""}`);
      start = 2;
    }
  }
  return { header, body: rows.slice(start), delim };
}

const metres = (h: string) => /\((m|metres?|meters?)\)|\[(m|metres?|meters?)\]|\b(metres?|meters?|m)$|\bm\b/i.test(h.trim());

/** Pipe and bit sizes: 13.375, 13-3/8, 13 3/8", 9⅝ and 12¼ style all read as inches. */
const VULGAR: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
export function parseSize(s: string): number {
  const t = s.trim().replace(/["”″]|in(ch(es)?)?\b/gi, "").trim();
  const only = t.match(/^(\d+)\/(\d+)$/);
  if (only) return Number(only[1]) / Number(only[2]);
  const v = t.match(/^(\d+)\s*([¼½¾⅛⅜⅝⅞])/);
  if (v) return Number(v[1]) + VULGAR[v[2]];
  const f = t.match(/^(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?/);
  if (f) {
    const whole = Number(f[1]);
    return f[2] ? whole + Number(f[2]) / Number(f[3]) : whole;
  }
  return NaN;
}
const isSize = (s: string) => /^\s*\d+(\s*[¼½¾⅛⅜⅝⅞]|[\s-]+\d+\/\d+)\s*["”″]?\s*$/.test(s) || /^\s*\d+(\.\d+)?\s*["”″]\s*$/.test(s);

const fmtIn = (x: number) => String(Math.round(x * 1000) / 1000);

/** Guess what a table holds from its header, the file name, and the shape of its rows. */
export function guessTable(text: string, name = ""): TableKind | null {
  const { header, body } = tableOf(text);
  const h = (header ?? []).join(" ").toLowerCase();
  const file = name.toLowerCase();
  if (/\binc|incl|azi|azim|direction/.test(h)) return "survey";
  if (/shoe|casing|csg|\bod\b|hole|bit|setting/.test(h)) return "casing";
  if (/formation|horizon|marker|\btops?\b|pick/.test(h)) return "tops";
  if (/survey|deviation|dev|traj|wellpath/.test(file)) return "survey";
  if (/casing|csg|schematic/.test(file)) return "casing";
  if (/tops|formation|marker|picks/.test(file)) return "tops";
  const first = body.find((r) => r.length > 1);
  if (!first) return null;
  const numeric = first.filter((c) => Number.isFinite(num(c))).length;
  const words = first.filter((c) => /[a-z]/i.test(c)).length;
  if (words === 1 && numeric >= 2) return "casing";
  if (words >= 1 && numeric === 1) return "tops";
  if (numeric >= 3) return "survey";
  return null;
}

function readSurvey(text: string): ImportOutcome {
  const { header } = tableOf(text);
  const res = parseSurveyText(text);
  if (!res.rows.length) return { kind: "error", message: "No survey stations found. The file needs at least a measured-depth column." };
  const notes: string[] = [];
  const mdHead = header?.[res.mapped.indexOf("md")] ?? "";
  let rows = res.rows;
  if (metres(mdHead)) {
    const conv = (v: string) => (v === "" ? "" : String(Math.round(Number(v) * FT_PER_M * 100) / 100));
    rows = rows.map((r) => ({ ...r, md: conv(r.md), tvd: conv(r.tvd), vs: conv(r.vs), ns: conv(r.ns), ew: conv(r.ew) }));
    notes.push("Depths were in metres and have been converted to feet.");
  }
  if (!res.mapped.includes("inc") || !res.mapped.includes("azi")) {
    if (header) notes.push("No inclination or azimuth column was recognised: check the header names (Inc, Azi).");
  }
  if (res.skipped) notes.push(`${res.skipped} line${res.skipped === 1 ? "" : "s"} without a depth skipped.`);
  return { kind: "survey", rows, notes };
}

function readCasing(text: string): ImportOutcome {
  const { header, body } = tableOf(text);
  const notes: string[] = [];
  type Col = "label" | "shoe" | "od" | "hole" | "top" | null;
  const cols: Col[] = header
    ? header.map((h) => {
        const s = h.toLowerCase();
        if (/hole|bit/.test(s)) return "hole";
        if (/\btop\b/.test(s) && !/shoe|bottom|base|set/.test(s)) return "top";
        if (/shoe|set|bottom|base|depth|\bmd\b/.test(s)) return "shoe";
        if (/\bod\b|size|outer|diam|o\.d/.test(s)) return "od";
        if (/name|string|label|casing|desc|type/.test(s)) return "label";
        return null;
      })
    : [];
  const shoeMetres = header ? metres(header[cols.indexOf("shoe")] ?? "") : false;
  const sizeMm = header ? /mm/i.test(`${header[cols.indexOf("od")] ?? ""} ${header[cols.indexOf("hole")] ?? ""}`) : false;
  const rows: CasingRow[] = [];
  for (const r of body) {
    let label = "";
    let shoe = NaN;
    let od = NaN;
    let hole = NaN;
    if (header && cols.some((c) => c === "shoe")) {
      r.forEach((c, i) => {
        const k = cols[i];
        if (k === "label") label = c;
        else if (k === "shoe") shoe = num(c);
        else if (k === "od") od = parseSize(c);
        else if (k === "hole") hole = parseSize(c);
      });
    } else {
      // No usable header: the words are the name, the biggest number the shoe, then OD and hole by size.
      const words = r.filter((c) => /[a-z]/i.test(c) && !isSize(c));
      label = words.join(" ");
      const sizes = r.filter((c) => !words.includes(c)).map((c) => (isSize(c) ? parseSize(c) : num(c))).filter((v) => Number.isFinite(v));
      if (sizes.length < 2) continue;
      const sorted = [...sizes].sort((a, b) => b - a);
      shoe = sorted[0];
      const rest = sizes.filter((v) => v !== shoe);
      od = Math.min(...rest);
      hole = rest.length > 1 ? Math.max(...rest) : NaN;
    }
    if (!Number.isFinite(shoe) || !Number.isFinite(od)) continue;
    if (shoeMetres) shoe *= FT_PER_M;
    if (sizeMm || od > 40) {
      od /= 25.4;
      if (Number.isFinite(hole)) hole /= 25.4;
    }
    rows.push({ label: label || `${fmtIn(od)}" casing`, shoe: String(Math.round(shoe)), od: fmtIn(od), hole: Number.isFinite(hole) ? fmtIn(hole) : "" });
  }
  if (!rows.length) return { kind: "error", message: "No casing strings found. Each row needs a shoe depth and an outside diameter." };
  rows.sort((a, b) => Number(a.shoe) - Number(b.shoe));
  if (shoeMetres) notes.push("Shoe depths were in metres and have been converted to feet.");
  if (sizeMm || rows.some((r) => Number(r.od) > 40)) notes.push("Sizes in millimetres converted to inches.");
  const odd = rows.filter((r) => r.hole && Number(r.hole) <= Number(r.od));
  if (odd.length) notes.push(`${odd.length} string${odd.length === 1 ? " has a hole size" : "s have hole sizes"} no bigger than the pipe: check the columns.`);
  return { kind: "casing", rows, notes };
}

function readTops(text: string): ImportOutcome {
  const { header, body } = tableOf(text);
  const notes: string[] = [];
  let nameCol = -1;
  let depthCol = -1;
  let basis = "tvd" as "tvd" | "md";
  if (header) {
    header.forEach((h, i) => {
      const s = h.toLowerCase();
      if (nameCol < 0 && /name|formation|horizon|marker|top|pick|unit/.test(s) && !/depth|tvd|\bmd\b/.test(s)) nameCol = i;
      if (/tvd/.test(s) && !/ss|subsea/.test(s)) {
        depthCol = i;
        basis = "tvd";
      } else if (depthCol < 0 && /depth|\bmd\b|measured/.test(s)) {
        depthCol = i;
        basis = /\bmd\b|measured/.test(s) ? "md" : "tvd";
      }
    });
  }
  const unitsM = header && depthCol >= 0 ? metres(header[depthCol]) : false;
  const rows: TopRow[] = [];
  for (const r of body) {
    let name = nameCol >= 0 ? r[nameCol] : r.filter((c) => /[a-z]/i.test(c)).join(" ");
    let d = depthCol >= 0 ? num(r[depthCol]) : NaN;
    if (!Number.isFinite(d)) d = r.map(num).find((v) => Number.isFinite(v)) ?? NaN;
    name = (name ?? "").trim();
    if (!name || !Number.isFinite(d)) continue;
    rows.push({ name, tvd: String(Math.round(unitsM ? d * FT_PER_M : d)) });
  }
  if (!rows.length) return { kind: "error", message: "No formation tops found. Each row needs a name and a depth." };
  rows.sort((a, b) => Number(a.tvd) - Number(b.tvd));
  if (unitsM) notes.push("Depths were in metres and have been converted to feet.");
  if (basis === "md") notes.push("Tops were given in measured depth and have been converted to TVD along the well path.");
  return { kind: "tops", rows, basis, notes };
}

export function readTable(text: string, kind: TableKind): ImportOutcome {
  return kind === "survey" ? readSurvey(text) : kind === "casing" ? readCasing(text) : readTops(text);
}

/* ------------------------------------------------------------------ */
/* LAS                                                                  */
/* ------------------------------------------------------------------ */

type LasLine = { mnem: string; unit: string; value: string; desc: string };

/** `MNEM.UNIT  VALUE : DESCRIPTION` (the value runs to the last colon). */
function lasLine(line: string): LasLine | null {
  const dot = line.indexOf(".");
  if (dot < 0) return null;
  const mnem = line.slice(0, dot).trim();
  const rest = line.slice(dot + 1);
  const sp = rest.search(/\s/);
  const unit = sp < 0 ? rest.trim() : rest.slice(0, sp).trim();
  const after = sp < 0 ? "" : rest.slice(sp);
  const colon = after.lastIndexOf(":");
  const value = (colon < 0 ? after : after.slice(0, colon)).trim();
  const desc = colon < 0 ? "" : after.slice(colon + 1).trim();
  return mnem ? { mnem: mnem.toUpperCase(), unit, value, desc } : null;
}

export const isLas = (text: string, name = "") => /\.las$/i.test(name) || /^\s*~V/im.test(text.slice(0, 4000));

export function parseLas(text: string, source: string): ImportOutcome {
  const sections: Record<string, LasLine[]> = {};
  let data: string[] = [];
  let sec = "";
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    if (l.startsWith("~")) {
      sec = l[1]?.toUpperCase() ?? "";
      if (sec === "A") {
        data = lines.slice(i + 1);
        break;
      }
      continue;
    }
    const parsed = lasLine(l);
    if (parsed) (sections[sec] ??= []).push(parsed);
  }
  const get = (s: string, m: string) => sections[s]?.find((x) => x.mnem === m);
  const vers = get("V", "VERS")?.value ?? "";
  if (/^3/.test(vers)) return { kind: "error", message: "LAS 3.0 is not supported yet. Save the file as LAS 2.0 from your log software." };
  const curvesHead = sections.C ?? [];
  if (curvesHead.length < 2) return { kind: "error", message: "No curves found: the ~Curve section must list the depth and at least one log." };
  if (!data.length) return { kind: "error", message: "No log data found after the ~A line." };

  // LAS 1.2 puts some well values in the description slot.
  const v12 = /^1/.test(vers);
  const wellVal = (m: string) => {
    const x = get("W", m);
    if (!x) return "";
    return (v12 && x.desc ? x.desc : x.value) || x.desc;
  };
  const nullRaw = num(get("W", "NULL")?.value);
  const NULL = Number.isFinite(nullRaw) ? nullRaw : -999.25;

  // Wrapped or not, the data is a stream of numbers in curve order.
  const n = curvesHead.length;
  const values: number[] = [];
  for (const line of data) {
    const t = line.trim();
    if (!t || t.startsWith("#") || t.startsWith("~")) continue;
    for (const c of t.split(/[\s,]+/)) {
      if (!c) continue;
      const v = Number(c);
      values.push(Number.isFinite(v) ? v : NaN);
    }
  }
  const rowsN = Math.floor(values.length / n);
  if (rowsN < 2) return { kind: "error", message: "The log has fewer than two depth samples." };

  const depthUnit = (get("W", "STRT")?.unit || curvesHead[0].unit || "ft").toLowerCase();
  const toFt = /^m$|^m\b|metre|meter/.test(depthUnit) ? FT_PER_M : 1;
  const notes: string[] = [];
  if (toFt !== 1) notes.push("Depths were in metres and have been converted to feet.");
  if (values.length % n) notes.push("The last data row was incomplete and was dropped.");

  let order = Array.from({ length: rowsN }, (_, i) => i);
  if (values[0] > values[(rowsN - 1) * n]) {
    order = order.reverse();
    notes.push("The log was recorded bottom-up; it is shown top-down.");
  }
  const stride = Math.max(1, Math.ceil(rowsN / MAX_SAMPLES));
  const picked = order.filter((_, i) => i % stride === 0 || i === order.length - 1);
  if (stride > 1) notes.push(`${rowsN.toLocaleString("en-US")} samples thinned to ${picked.length.toLocaleString("en-US")} for display (1 in ${stride}).`);

  const isNull = (v: number) => !Number.isFinite(v) || Math.abs(v - NULL) < 1e-6 * Math.max(1, Math.abs(NULL)) || v === -999.25 || v === -9999;
  const sig = (v: number) => Number(v.toPrecision(5));
  const depth = picked.map((i) => Math.round(values[i * n] * toFt * 10) / 10);

  let curves: LogCurve[] = curvesHead.slice(1).map((c, k) => ({
    mnem: c.mnem,
    unit: c.unit,
    desc: c.desc.replace(/^\d+\s+/, ""),
    values: picked.map((i) => {
      const v = values[i * n + k + 1];
      return isNull(v) ? null : sig(v);
    }),
  }));
  const empty = curves.filter((c) => c.values.every((v) => v === null));
  curves = curves.filter((c) => !empty.includes(c));
  if (empty.length) notes.push(`${empty.length} curve${empty.length === 1 ? " had" : "s had"} no data and ${empty.length === 1 ? "was" : "were"} left out (${empty.map((c) => c.mnem).join(", ")}).`);
  if (curves.length > MAX_CURVES) {
    const ranked = [...curves].sort((a, b) => curveRank(a.mnem) - curveRank(b.mnem));
    const keep = new Set(ranked.slice(0, MAX_CURVES));
    notes.push(`Kept ${MAX_CURVES} of ${curves.length} curves: ${curves.filter((c) => !keep.has(c)).map((c) => c.mnem).join(", ")} left out.`);
    curves = curves.filter((c) => keep.has(c));
  }
  if (!curves.length) return { kind: "error", message: "Every curve in the file is empty (all null values)." };

  return {
    kind: "las",
    logs: {
      source,
      well: wellVal("WELL") || source.replace(/\.[^.]+$/, ""),
      company: wellVal("COMP") || undefined,
      field: wellVal("FLD") || undefined,
      depth,
      curves,
      originalSamples: rowsN,
      importedAt: new Date().toISOString(),
    },
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Curve families: which logs to show first, and how to scale them     */
/* ------------------------------------------------------------------ */

export type CurveFamily = "gamma" | "resistivity" | "density" | "neutron" | "sonic" | "caliper" | "sp" | "pef" | "other";

export function familyOf(mnem: string, unit = ""): CurveFamily {
  const m = mnem.toUpperCase();
  const u = unit.toUpperCase();
  if (/^(GR|SGR|CGR|HSGR|GRC|GAM|GRD|ECGR)/.test(m) || u === "GAPI") return "gamma";
  if (/^(RT|ILD|ILM|LLD|LLS|RD|RS|RM|RES|AT|AF|HDRS|HMRS|MSFL|RXO|SFL|M2R|P[0-9]{2}H|A[0-9]{2}H)/.test(m) || /OHM/.test(u)) return "resistivity";
  if (/^(RHOB|RHOZ|DEN|ZDEN|RHO)/.test(m) || /G\/C/.test(u)) return "density";
  if (/^(NPHI|TNPH|NPOR|CNC|NEU|PHIN|NPHS)/.test(m)) return "neutron";
  if (/^(DT|DTC|DTCO|AC|SON|DTS)/.test(m) || /US\/F/.test(u)) return "sonic";
  if (/^(CALI|CAL|HCAL|C1|C2|BS)/.test(m)) return "caliper";
  if (/^SP/.test(m)) return "sp";
  if (/^(PEF|PE|PEFZ)/.test(m)) return "pef";
  return "other";
}

const RANK: Record<CurveFamily, number> = { gamma: 0, resistivity: 1, density: 2, neutron: 3, sonic: 4, caliper: 5, sp: 6, pef: 7, other: 8 };
const curveRank = (mnem: string) => RANK[familyOf(mnem)];

/** The tracks a geologist would put up first: gamma, deep resistivity, density, neutron. */
export function defaultTracks(curves: LogCurve[]): string[] {
  const out: string[] = [];
  const seen = new Set<CurveFamily>();
  for (const c of [...curves].sort((a, b) => curveRank(a.mnem) - curveRank(b.mnem))) {
    const f = familyOf(c.mnem, c.unit);
    if (f !== "other" && seen.has(f)) continue;
    seen.add(f);
    out.push(c.mnem);
    if (out.length === 4) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* One entry point for any file                                        */
/* ------------------------------------------------------------------ */

export function readWellFile(name: string, text: string, as?: TableKind): ImportOutcome {
  if (!as && isLas(text, name)) return parseLas(text, name);
  const kind = as ?? guessTable(text, name);
  if (!kind) return { kind: "error", message: "Could not tell what this file holds. Choose survey, casing or tops below." };
  return readTable(text, kind);
}

/* ------------------------------------------------------------------ */
/* Templates users can download, fill in, and import back              */
/* ------------------------------------------------------------------ */

export const TEMPLATES: Record<FileKind, { file: string; text: () => string }> = {
  survey: {
    file: "survey-template.csv",
    text: () =>
      ["MD (ft),Inc (deg),Azi (deg)", "0,0,0", "1000,0.2,110", "2500,0.5,95", "3000,6,46", "3500,15.5,45.2", "4000,25,44.8", "4500,30.1,45", "6000,30,45.3", "9000,29.8,45.1"].join("\n"),
  },
  casing: {
    file: "casing-template.csv",
    text: () => ['Name,Shoe MD (ft),OD (in),Hole (in)', '"20"" conductor",120,20,26', '"13-3/8"" surface",1500,13-3/8,17-1/2', '"9-5/8"" intermediate",7000,9-5/8,12-1/4'].join("\n"),
  },
  tops: {
    file: "tops-template.csv",
    text: () => ["Formation,Top TVD (ft)", "Upper shale,1800", "Sand A,4700", "Massive limestone,6450", "Reservoir,8800"].join("\n"),
  },
  las: {
    file: "example-well.las",
    text: () => exampleLas(),
  },
};

/** A synthetic but plausible log: shale baseline, sands with low gamma and high resistivity in the pay. */
function exampleLas() {
  const head = [
    "~VERSION INFORMATION",
    " VERS.                 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0",
    " WRAP.                  NO : ONE LINE PER DEPTH STEP",
    "~WELL INFORMATION",
    " STRT.FT            1000.0 : START DEPTH",
    " STOP.FT            9400.0 : STOP DEPTH",
    " STEP.FT               2.0 : STEP",
    " NULL.             -999.25 : NULL VALUE",
    " COMP.        DRILLSIM     : COMPANY",
    " WELL.        DS-2 EXAMPLE : WELL",
    " FLD.         TRAINING     : FIELD",
    "~CURVE INFORMATION",
    " DEPT.FT                   : 1 DEPTH",
    " GR  .GAPI                 : 2 GAMMA RAY",
    " RT  .OHMM                 : 3 DEEP RESISTIVITY",
    " RHOB.G/C3                 : 4 BULK DENSITY",
    " NPHI.V/V                  : 5 NEUTRON POROSITY",
    " CALI.IN                   : 6 CALIPER",
    "~A  DEPT       GR        RT        RHOB      NPHI      CALI",
  ];
  const sands = [
    { top: 4700, base: 4900, pay: false },
    { top: 7950, base: 8050, pay: true },
    { top: 8800, base: 9150, pay: true },
  ];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const out: string[] = [];
  // Slow and fast wander, like real bedding, rather than a regular wave.
  let slow = 0;
  let fast = 0;
  for (let d = 1000; d <= 9400; d += 2) {
    slow = 0.985 * slow + 0.17 * rnd();
    fast = 0.75 * fast + 0.6 * rnd();
    const s = sands.find((x) => d >= x.top && d <= x.base);
    const lime = d >= 6450 && d < 7150;
    let gr = 92 + 14 * slow + 5 * fast;
    let rt = Math.exp(0.45 + 0.25 * slow + 0.06 * fast);
    let rhob = 2.45 + 0.03 * rnd() + (d / 9400) * 0.12;
    let nphi = 0.32 + 0.02 * rnd();
    if (lime) {
      gr = 22 + 6 * rnd();
      rt = 40 + 10 * rnd();
      rhob = 2.68 + 0.02 * rnd();
      nphi = 0.06 + 0.01 * rnd();
    }
    if (s) {
      gr = 35 + 8 * rnd();
      const oil = s.pay && d < s.base - 40;
      rt = oil ? 28 + 12 * Math.sin(d / 9) + 4 * rnd() : 0.7 + 0.1 * rnd();
      rhob = 2.28 + 0.03 * rnd();
      nphi = 0.22 + 0.02 * rnd();
    }
    const cali = 8.6 + (d < 7000 ? 3.7 : 0) + (gr > 100 ? 0.4 * Math.abs(rnd()) : 0.05 * rnd());
    const f = (v: number, p: number) => v.toFixed(p).padStart(10);
    out.push(`${d.toFixed(1).padStart(8)}${f(gr, 2)}${f(Math.max(0.2, rt), 3)}${f(rhob, 3)}${f(nphi, 3)}${f(cali, 2)}`);
  }
  return [...head, ...out].join("\n");
}
