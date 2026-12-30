import { ObjectId } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUserDoc: vi.fn() }));

import { adminEmails, isAdmin, isAdminEmail } from "@/lib/admin/auth";
import { emailVerificationRequired, hasConfirmedEmail, hasProGrant, isSuspended, isVerified, toSessionUser, type UserDoc } from "@/lib/auth/users";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 30);

const user = (over: Partial<UserDoc> = {}): UserDoc => ({
  _id: new ObjectId(),
  email: "learner@example.com",
  name: "Ada Learner",
  passwordHash: "x",
  country: "GB",
  createdAt: new Date(NOW),
  updatedAt: new Date(NOW),
  sessionVersion: 1,
  emailVerifiedAt: new Date(NOW),
  subscription: null,
  ...over,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("admin addresses", () => {
  it("parses a comma or space separated list, case-insensitively", () => {
    vi.stubEnv("ADMIN_EMAILS", " Boss@Example.com, ops@example.com  second@example.org ");
    expect([...adminEmails()]).toEqual(["boss@example.com", "ops@example.com", "second@example.org"]);
    expect(isAdminEmail("BOSS@example.com ")).toBe(true);
    expect(isAdminEmail("someone@example.com")).toBe(false);
  });

  it("has no admins when unset", () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(adminEmails().size).toBe(0);
    expect(isAdmin(user({ email: "boss@example.com" }))).toBe(false);
  });

  it("needs the address confirmed", () => {
    vi.stubEnv("ADMIN_EMAILS", "boss@example.com");
    expect(isAdmin(user({ email: "boss@example.com" }))).toBe(true);
    expect(isAdmin(user({ email: "boss@example.com", emailVerifiedAt: null }))).toBe(false);
  });
});

describe("complimentary Pro and suspension", () => {
  it("gives Pro only while the grant runs", () => {
    const grant = { until: new Date(NOW + 10 * DAY), reason: "pilot", by: "boss@example.com", at: new Date(NOW) };
    expect(hasProGrant(user({ proGrant: grant }), NOW)).toBe(true);
    expect(hasProGrant(user({ proGrant: grant }), NOW + 11 * DAY)).toBe(false);
    expect(hasProGrant(user({ proGrant: null }), NOW)).toBe(false);
    expect(hasProGrant(user(), NOW)).toBe(false);
  });

  it("shows a running grant as Pro in the session", () => {
    const until = new Date(Date.now() + 10 * DAY);
    expect(toSessionUser(user({ proGrant: { until, reason: "pilot", by: "a@b.co", at: new Date() } })).plan).toBe("pro");
    expect(toSessionUser(user({ proGrant: { until: new Date(Date.now() - DAY), reason: "pilot", by: "a@b.co", at: new Date() } })).plan).toBe("free");
  });

  it("treats a set suspendedAt as suspended", () => {
    expect(isSuspended(user({ suspendedAt: new Date(NOW) }))).toBe(true);
    expect(isSuspended(user({ suspendedAt: null }))).toBe(false);
    expect(isSuspended(user())).toBe(false);
  });
});

describe("EMAIL_VERIFICATION=off", () => {
  it("is on unless set to off", () => {
    vi.stubEnv("EMAIL_VERIFICATION", "");
    expect(emailVerificationRequired()).toBe(true);
    expect(isVerified(user({ emailVerifiedAt: null }))).toBe(false);
    vi.stubEnv("EMAIL_VERIFICATION", "on");
    expect(emailVerificationRequired()).toBe(true);
  });

  it("treats unconfirmed accounts as confirmed, but keeps the real state", () => {
    vi.stubEnv("EMAIL_VERIFICATION", " OFF ");
    const u = user({ emailVerifiedAt: null });
    expect(isVerified(u)).toBe(true);
    expect(toSessionUser(u).emailVerified).toBe(true);
    expect(hasConfirmedEmail(u)).toBe(false);
  });

  it("lets a listed admin in without a confirmed address", () => {
    vi.stubEnv("ADMIN_EMAILS", "boss@example.com");
    vi.stubEnv("EMAIL_VERIFICATION", "off");
    expect(isAdmin(user({ email: "boss@example.com", emailVerifiedAt: null }))).toBe(true);
  });
});
