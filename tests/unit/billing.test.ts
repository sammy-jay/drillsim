import { describe, expect, it } from "vitest";
import { PRO_PRICES, TEAM_BANDS, TEAM_CUSTOM_ABOVE, TEAM_MIN_SEATS, providerForCountry, teamQuote, yearlySavingPct } from "@/lib/billing/plans";

describe("team quotes", () => {
  it("prices the whole team at its band's rate", () => {
    expect(teamQuote(10, "USD")).toMatchObject({ seats: 10, perSeat: 59, total: 590 });
    expect(teamQuote(25, "USD")).toMatchObject({ perSeat: 49, total: 1225 });
    expect(teamQuote(100, "NGN")).toMatchObject({ perSeat: 32_000, total: 3_200_000 });
  });

  it("never goes below the minimum team size or uses fractions", () => {
    expect(teamQuote(1, "USD").seats).toBe(TEAM_MIN_SEATS);
    expect(teamQuote(12.7, "USD").seats).toBe(12);
  });

  it("is cheaper per seat than an individual yearly plan, and cheaper as teams grow", () => {
    for (const cur of ["USD", "NGN"] as const) {
      let last = Infinity;
      for (const b of TEAM_BANDS) {
        expect(b.perSeat[cur]).toBeLessThan(PRO_PRICES.yearly[cur]);
        expect(b.perSeat[cur]).toBeLessThan(last);
        last = b.perSeat[cur];
      }
      expect(teamQuote(TEAM_MIN_SEATS, cur).savingPct).toBeGreaterThan(0);
    }
  });

  it("has bands with no gaps or overlaps", () => {
    expect(TEAM_BANDS[0].from).toBe(TEAM_MIN_SEATS);
    for (let i = 1; i < TEAM_BANDS.length; i++) expect(TEAM_BANDS[i].from).toBe((TEAM_BANDS[i - 1].to ?? NaN) + 1);
    expect(TEAM_BANDS.at(-1)?.to).toBeNull();
  });

  it("asks very large teams to talk to us", () => {
    expect(teamQuote(TEAM_CUSTOM_ABOVE, "USD").custom).toBe(false);
    expect(teamQuote(TEAM_CUSTOM_ABOVE + 1, "USD").custom).toBe(true);
  });
});

describe("individual plans", () => {
  it("sends Nigeria to Paystack and everyone else to Stripe", () => {
    expect(providerForCountry("NG")).toBe("paystack");
    expect(providerForCountry("GB")).toBe("stripe");
    expect(providerForCountry(null)).toBe("stripe");
  });
  it("makes yearly cheaper than twelve months", () => {
    expect(yearlySavingPct("USD")).toBeGreaterThan(0);
    expect(yearlySavingPct("NGN")).toBeGreaterThan(0);
  });
});
