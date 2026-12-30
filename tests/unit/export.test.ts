import { describe, expect, it } from "vitest";
import { attemptsCsv, csvCell, dayBound, summaryCsv, toCsv } from "@/lib/training/export";
import type { ResultView } from "@/lib/training/results";

const result = (over: Partial<ResultView>): ResultView => ({
  id: "r1",
  at: "2026-12-01T09:30:00.000Z",
  userId: "u1",
  userName: "Ada Obi",
  you: false,
  scenario: "kick-drill",
  score: 82,
  passed: true,
  seconds: 300,
  summary: "Shut in at 4.2 bbl",
  parts: [{ label: "Kick size", got: 30, max: 30, note: "" }],
  faults: [],
  ...over,
} as ResultView);

describe("csvCell", () => {
  it("leaves plain text alone and quotes commas, quotes and new lines", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(42)).toBe("42");
  });

  it("stops a spreadsheet from running a cell as a formula", () => {
    for (const s of ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\tx", "\rx"]) expect(csvCell(s).replace(/^"/, "")).toMatch(/^'/);
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });
});

describe("toCsv", () => {
  it("starts with a byte-order mark and ends rows with CRLF", () => {
    const s = toCsv([["a", "b"], [1, 2]]);
    expect(s.startsWith("\uFEFF")).toBe(true);
    expect(s.slice(1)).toBe("a,b\r\n1,2\r\n");
  });
});

describe("training exports", () => {
  const people = [
    { userId: "u1", name: "Ada Obi", email: "ada@example.com" },
    { userId: "u2", name: "Ben Eze", email: null },
  ];

  it("writes one row per attempt, oldest first, with emails", () => {
    const csv = attemptsCsv(
      [result({ id: "b", at: "2026-12-02T10:00:00.000Z", scenario: "hazard-hunt", score: 60, passed: false, faults: ["Missed the open hatch"] }), result({ id: "a" })],
      people,
    );
    const rows = csv.slice(1).trim().split("\r\n");
    expect(rows[0]).toMatch(/^Date,Trainee,Email,Scenario,Score,Passed/);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain("2026-12-01 09:30 UTC");
    expect(rows[1]).toContain("ada@example.com");
    expect(rows[1]).toContain("Yes");
    expect(rows[1]).toContain("Kick size 30/30");
    expect(rows[2]).toContain("No");
    expect(rows[2]).toContain("Missed the open hatch");
  });

  it("lists every trainee in the summary, even without results", () => {
    const csv = summaryCsv([result({})], people);
    const rows = csv.slice(1).trim().split("\r\n");
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.startsWith("Ada Obi,ada@example.com,1,82,Yes"))).toBe(true);
    expect(rows.some((r) => r.startsWith("Ben Eze,,0,"))).toBe(true);
  });
});

describe("dayBound", () => {
  it("parses a day as UTC, with the end of day when asked", () => {
    expect(dayBound("2026-12-01")?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(dayBound("2026-12-01", true)?.toISOString()).toBe("2026-12-01T23:59:59.999Z");
  });
  it("ignores anything else", () => {
    for (const v of ["", "2026-1-1", "yesterday", "2026-13-45", null, 5]) expect(dayBound(v)).toBeNull();
  });
});
