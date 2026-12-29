import type { BillingInterval, BillingProvider, PlanId } from "@/lib/billing/plans";

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "unpaid"
  | "paused";

/** Subscription as stored on the user document. */
export type SubscriptionRecord = {
  provider: BillingProvider;
  status: SubscriptionStatus;
  interval: BillingInterval | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  subscriptionId: string | null;
  /** Paystack only: needed to manage or disable the subscription. */
  emailToken?: string | null;
  updatedAt: Date;
};

/** The narrow, serialisable user shape handed to components. Never includes secrets. */
export type SessionUser = {
  id: string;
  name: string;
  email: string;
  country: string | null;
  emailVerified: boolean;
  plan: PlanId;
  /** Pro through a company workspace's team licence, when the user holds one of its seats. */
  team: { workspaceId: string; name: string; until: string } | null;
  subscription: {
    provider: BillingProvider;
    status: SubscriptionStatus;
    interval: BillingInterval | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
};
