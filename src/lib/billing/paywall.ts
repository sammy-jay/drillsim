import type { Level } from "@/lib/learn/types";
import type { PlanId } from "./plans";

/*
 * Pro gating. Off by default so everything stays free while the product grows;
 * set PAYWALL_ENABLED=true to require Pro for the content below.
 */
export function isPaywallEnabled() {
  return process.env.PAYWALL_ENABLED === "true";
}

export type Gate = "lesson" | "exam" | "certificates";

export function requiresPro(gate: Gate, level?: Level) {
  if (!isPaywallEnabled()) return false;
  if (gate === "lesson") return level !== undefined && level !== "Foundation";
  return true;
}

export function canAccess(plan: PlanId, gate: Gate, level?: Level) {
  return plan === "pro" || !requiresPro(gate, level);
}
