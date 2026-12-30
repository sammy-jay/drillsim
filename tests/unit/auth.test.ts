import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { LoginSchema, ResetSchema, SignupSchema, safeNext } from "@/lib/auth/definitions";
import { planOf, toSessionUser, type UserDoc } from "@/lib/auth/users";
import type { SubscriptionRecord } from "@/lib/auth/types";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 30);
const sub = (over: Partial<SubscriptionRecord>): SubscriptionRecord => ({
  provider: "stripe",
  status: "active",
  interval: "yearly",
  currentPeriodEnd: new Date(NOW + 30 * DAY),
  cancelAtPeriodEnd: false,
  subscriptionId: "sub_123",
  updatedAt: new Date(NOW),
  ...over,
});

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/learn/well-control")).toBe("/learn/well-control");
    expect(safeNext("/workspace/abc?tab=training")).toBe("/workspace/abc?tab=training");
  });
  it("refuses other sites and auth pages", () => {
    for (const v of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/api/auth/verify", "/login", "/reset-password?token=x", "", null, 3]) {
      expect(safeNext(v)).toBe("/dashboard");
    }
  });
});

describe("planOf", () => {
  it("is free with no subscription", () => {
    expect(planOf(null, NOW)).toBe("free");
  });
  it("is Pro while active or trialing", () => {
    expect(planOf(sub({}), NOW)).toBe("pro");
    expect(planOf(sub({ status: "trialing" }), NOW)).toBe("pro");
  });
  it("keeps Pro for a short grace period after a late renewal", () => {
    expect(planOf(sub({ currentPeriodEnd: new Date(NOW - DAY) }), NOW)).toBe("pro");
    expect(planOf(sub({ currentPeriodEnd: new Date(NOW - 3 * DAY) }), NOW)).toBe("free");
  });
  it("keeps Pro after cancelling until the paid period ends", () => {
    expect(planOf(sub({ status: "canceled", cancelAtPeriodEnd: true }), NOW)).toBe("pro");
    expect(planOf(sub({ status: "canceled", currentPeriodEnd: new Date(NOW - DAY) }), NOW)).toBe("free");
    expect(planOf(sub({ status: "unpaid" }), NOW)).toBe("free");
  });
});

describe("toSessionUser", () => {
  it("never hands secrets to the browser", () => {
    const doc: UserDoc = {
      _id: new ObjectId(),
      email: "ada@example.com",
      name: "Ada",
      passwordHash: "scrypt$secret",
      country: "NG",
      sessionVersion: 3,
      emailVerifiedAt: new Date(NOW),
      createdAt: new Date(NOW),
      updatedAt: new Date(NOW),
      subscription: sub({ provider: "paystack", emailToken: "tok_secret", subscriptionId: "SUB_secret" }),
      paystackCustomerCode: "CUS_secret",
    };
    const u = toSessionUser(doc);
    const json = JSON.stringify(u);
    for (const secret of ["scrypt$secret", "tok_secret", "SUB_secret", "CUS_secret", "sessionVersion", "passwordHash"]) expect(json).not.toContain(secret);
    expect(u).toMatchObject({ email: "ada@example.com", emailVerified: true, team: null });
  });
});

describe("form schemas", () => {
  const good = { name: "Ada Obi", email: "ada@example.com", password: "drill1ng", country: "NG" };
  it("accepts a valid sign-up", () => {
    expect(SignupSchema.safeParse(good).success).toBe(true);
  });
  it("rejects weak passwords, bad emails and unknown countries", () => {
    expect(SignupSchema.safeParse({ ...good, password: "short1" }).success).toBe(false);
    expect(SignupSchema.safeParse({ ...good, password: "lettersonly" }).success).toBe(false);
    expect(SignupSchema.safeParse({ ...good, password: "12345678" }).success).toBe(false);
    expect(SignupSchema.safeParse({ ...good, email: "not-an-email" }).success).toBe(false);
    expect(SignupSchema.safeParse({ ...good, country: "XX" }).success).toBe(false);
  });
  it("requires both login fields", () => {
    expect(LoginSchema.safeParse({ email: "ada@example.com", password: "" }).success).toBe(false);
  });
  it("requires matching passwords on reset", () => {
    expect(ResetSchema.safeParse({ token: "t", password: "drill1ng", confirm: "drill1ng" }).success).toBe(true);
    expect(ResetSchema.safeParse({ token: "t", password: "drill1ng", confirm: "drill2ng" }).success).toBe(false);
  });
});
