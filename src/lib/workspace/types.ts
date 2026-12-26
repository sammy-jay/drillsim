/*
 * Company workspaces: types shared by the server and the browser, and the checks applied to a
 * well before it is stored (it arrives from the browser, so nothing in it is trusted).
 */

import type { PlotRow } from "@/lib/calc/surveyData";
import type { CasingRow, LogCurve, LogSet, TopRow } from "@/lib/import/wellFiles";

export type Role = "owner" | "admin" | "member";
export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member" };
export const canManage = (r: Role | null | undefined) => r === "owner" || r === "admin";

export type WellStatus = "planned" | "drilling" | "completed" | "suspended";
export const WELL_STATUS: { id: WellStatus; label: string }[] = [
  { id: "planned", label: "Planned" },
  { id: "drilling", label: "Drilling" },
  { id: "completed", label: "Completed" },
  { id: "suspended", label: "Suspended" },
];
export const isWellStatus = (v: unknown): v is WellStatus => WELL_STATUS.some((s) => s.id === v);

export type TargetRow = { name: string; tvd: string; ns: string; ew: string; radius: string };

/** Everything the Well Plotter needs to redraw a well. */
export type SharedWellData = {
  wellName: string;
  vsAz: string;
  elevation: string;
  openHole: string;
  useGiven: boolean;
  rows: PlotRow[];
  casing: CasingRow[];
  tops: TopRow[];
  targets: TargetRow[];
  logs?: LogSet | null;
  logTracks?: string[];
};

/** A well as listed in a workspace (no survey or logs). */
export type WellSummary = {
  id: string;
  name: string;
  field: string;
  rig: string;
  status: WellStatus;
  tdMd: number | null;
  stations: number;
  strings: number;
  hasLogs: boolean;
  updatedAt: string;
  updatedByName: string;
};

export type WorkspaceSummary = { id: string; name: string; role: Role; members: number; wells: number };

export const LIMITS = {
  workspacesOwned: 5,
  members: 100,
  wells: 300,
  wellBytes: 700_000,
  name: 80,
};

/* ------------------------------------------------------------------ */
/* Sanitising                                                          */
/* ------------------------------------------------------------------ */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 40) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
export const cleanText = (v: unknown, max: number = LIMITS.name) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

function rowsOf<K extends string>(v: unknown, keys: readonly K[], max: number, len = 40): Record<K, string>[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, max)
    .filter(isObj)
    .map((r) => Object.fromEntries(keys.map((k) => [k, str(r[k], len)])) as Record<K, string>);
}

function cleanLogs(v: unknown): LogSet | null {
  if (!isObj(v) || !Array.isArray(v.depth) || !Array.isArray(v.curves)) return null;
  const depth = v.depth.slice(0, 2000).map((d) => (typeof d === "number" && Number.isFinite(d) ? d : NaN));
  if (depth.some((d) => Number.isNaN(d)) || depth.length < 2) return null;
  const curves: LogCurve[] = v.curves
    .slice(0, 12)
    .filter(isObj)
    .map((c) => ({
      mnem: cleanText(c.mnem, 16),
      unit: cleanText(c.unit, 16),
      desc: cleanText(c.desc, 80),
      values: Array.isArray(c.values) ? c.values.slice(0, depth.length).map((x) => (typeof x === "number" && Number.isFinite(x) ? x : null)) : [],
    }))
    .filter((c) => c.mnem && c.values.length === depth.length);
  if (!curves.length) return null;
  return {
    source: cleanText(v.source, 120),
    well: cleanText(v.well, LIMITS.name),
    company: cleanText(v.company, LIMITS.name) || undefined,
    field: cleanText(v.field, LIMITS.name) || undefined,
    depth,
    curves,
    originalSamples: typeof v.originalSamples === "number" ? Math.max(0, Math.round(v.originalSamples)) : depth.length,
    importedAt: typeof v.importedAt === "string" && !Number.isNaN(Date.parse(v.importedAt)) ? v.importedAt : new Date().toISOString(),
  };
}

export function sanitizeWellData(v: unknown): SharedWellData | null {
  if (!isObj(v)) return null;
  const rows = rowsOf(v.rows, ["md", "inc", "azi", "tvd", "vs", "ns", "ew"] as const, 3000);
  if (!rows.length) return null;
  const logs = cleanLogs(v.logs);
  return {
    wellName: cleanText(v.wellName),
    vsAz: str(v.vsAz, 12),
    elevation: str(v.elevation, 12),
    openHole: str(v.openHole, 12),
    useGiven: v.useGiven === true,
    rows,
    casing: rowsOf(v.casing, ["label", "shoe", "od", "hole"] as const, 30, LIMITS.name),
    tops: rowsOf(v.tops, ["name", "tvd"] as const, 150, LIMITS.name),
    targets: rowsOf(v.targets, ["name", "tvd", "ns", "ew", "radius"] as const, 30, LIMITS.name),
    logs,
    logTracks: logs && Array.isArray(v.logTracks) ? v.logTracks.slice(0, 6).map((t) => cleanText(t, 16)).filter((t) => logs.curves.some((c) => c.mnem === t)) : [],
  };
}

/** Deepest measured depth among the survey stations. */
export function tdOf(d: SharedWellData): number | null {
  let td: number | null = null;
  for (const r of d.rows) {
    const v = Number(r.md);
    if (r.md !== "" && Number.isFinite(v)) td = td === null ? v : Math.max(td, v);
  }
  return td;
}
