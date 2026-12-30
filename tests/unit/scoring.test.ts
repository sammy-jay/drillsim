import { describe, expect, it } from "vitest";
import { HUNT_SECONDS, pickHazards, scoreHunt } from "@/lib/training/hazards";
import {
  ANNULAR_FT,
  FAIL_GAIN,
  closeBop,
  jointsOf,
  kmwFrom,
  newKickDrill,
  notify,
  openHcr,
  record,
  scoreKick,
  setHoist,
  startFlowCheck,
  stopPumps,
  stopRotation,
  tickKick,
  type KickDrill,
} from "@/lib/training/kickDrill";

const DT = 0.25;

function until(k: KickDrill, done: () => boolean, maxTicks = 40_000) {
  for (let i = 0; i < maxTicks && !done(); i++) tickKick(k, DT);
  expect(done(), "the drill reached the expected state").toBe(true);
}

describe("kick drill scoring", () => {
  it("passes a textbook shut-in with the right readings", () => {
    const k = newKickDrill(12345);
    until(k, () => k.influxAt !== null);
    stopRotation(k);
    until(k, () => k.s.drill.rpm < 1);
    setHoist(k, 1);
    // Space out: off bottom, with no tool joint across the annular.
    until(k, () => k.off >= 6 && !jointsOf(k).some((z) => Math.abs(z - ANNULAR_FT) < 2));
    setHoist(k, 0);
    stopPumps(k);
    until(k, () => k.s.drill.flow < 1);
    startFlowCheck(k);
    until(k, () => k.flowCheck?.result != null);
    closeBop(k, "annular");
    until(k, () => k.phase === "shut-in");
    openHcr(k);
    notify(k);
    for (let i = 0; i < 2000; i++) tickKick(k, DT);
    const f = k.final!;
    record(k, { sidpp: f.sidpp, sicp: f.sicp, kmw: f.kmw });

    const s = scoreKick(k);
    expect(k.phase).toBe("done");
    expect(s.faults).toEqual([]);
    expect(s.passed).toBe(true);
    expect(s.total).toBeGreaterThanOrEqual(90);
    expect(s.parts.reduce((a, p) => a + p.max, 0)).toBe(100);
  });

  it("fails a drill where nobody reacts", () => {
    const k = newKickDrill(777);
    until(k, () => k.phase === "failed", 200_000);
    const s = scoreKick(k);
    expect(s.passed).toBe(false);
    expect(s.reactionSec).toBeNull();
    expect(s.faults.some((f) => f.text.includes(`${FAIL_GAIN} bbl`))).toBe(true);
  });

  it("works out kill mud weight as MW + SIDPP / (0.052 × TVD)", () => {
    expect(kmwFrom(10, 520, 10_000)).toBeCloseTo(11, 6);
  });
});

describe("hazard hunt scoring", () => {
  it("gives full marks for every hazard, fast, with no false flags", () => {
    const s = scoreHunt(7, 7, 0, 0);
    expect(s.total).toBe(100);
    expect(s.passed).toBe(true);
  });

  it("only gives time points when everything is found", () => {
    const s = scoreHunt(6, 7, 0, 10);
    expect(s.parts.find((p) => p.label === "Time")?.got).toBe(0);
  });

  it("takes accuracy points for false flags and fails a poor hunt", () => {
    expect(scoreHunt(7, 7, 3, HUNT_SECONDS).total).toBeLessThan(scoreHunt(7, 7, 0, HUNT_SECONDS).total);
    expect(scoreHunt(3, 7, 4, HUNT_SECONDS).passed).toBe(false);
  });

  it("picks the same distinct hazards for the same seed", () => {
    const a = pickHazards(42);
    expect(pickHazards(42)).toEqual(a);
    expect(new Set(a).size).toBe(a.length);
  });
});
