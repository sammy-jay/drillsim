import { SCENARIO_LABEL, traineeStats, type ResultView } from "./results";

/*
 * Training records for audits and HSE files: CSV for spreadsheets (one row per attempt, or one
 * row per trainee) built from the same results the instructor view shows.
 */

/** One CSV cell. Quotes when needed, and neutralises text a spreadsheet would run as a formula. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV text with a byte-order mark so Excel reads the UTF-8 (names, °, ½) correctly. */
export function toCsv(rows: unknown[][]): string {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const iso = (s: string | null) => (s ? new Date(s).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "");
const minutes = (sec: number) => Math.round((sec / 60) * 10) / 10;
const yn = (v: boolean | null) => (v === null ? "" : v ? "Yes" : "No");

export type Person = { userId: string; name: string; email: string | null };

export function attemptsCsv(results: ResultView[], people: Person[]) {
  const email = new Map(people.map((p) => [p.userId, p.email ?? ""]));
  const rows: unknown[][] = [["Date", "Trainee", "Email", "Scenario", "Score", "Passed", "Minutes", "Summary", "Breakdown", "Points lost for"]];
  for (const r of [...results].sort((a, b) => a.at.localeCompare(b.at))) {
    rows.push([
      iso(r.at),
      r.userName,
      email.get(r.userId) ?? "",
      SCENARIO_LABEL[r.scenario],
      r.score ?? "",
      yn(r.passed),
      minutes(r.seconds),
      r.summary,
      r.parts.map((p) => `${p.label} ${p.got}/${p.max}`).join("; "),
      r.faults.join("; "),
    ]);
  }
  return toCsv(rows);
}

export function summaryCsv(results: ResultView[], people: Person[]) {
  const email = new Map(people.map((p) => [p.userId, p.email ?? ""]));
  const rows: unknown[][] = [
    ["Trainee", "Email", "Kick drill attempts", "Kick drill best", "Kick drill passed", "Hazard hunt attempts", "Hazard hunt best", "Hazard hunt passed", "Practice minutes", "Last active"],
  ];
  for (const t of traineeStats(results, people)) {
    const k = t.scored["kick-drill"];
    const h = t.scored["hazard-hunt"];
    rows.push([
      t.name,
      email.get(t.userId) ?? "",
      k.attempts,
      k.best ?? "",
      k.attempts ? yn(k.passes > 0) : "",
      h.attempts,
      h.best ?? "",
      h.attempts ? yn(h.passes > 0) : "",
      minutes(t.practiceSeconds),
      iso(t.lastAt),
    ]);
  }
  return toCsv(rows);
}

/** Parses an optional YYYY-MM-DD bound; `end` moves it to the end of that day (UTC). */
export function dayBound(v: unknown, end = false): Date | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}
