import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { toObjectId, usersCollection, type UserDoc } from "@/lib/auth/users";
import type { SubscriptionStatus } from "@/lib/auth/types";
import { PRO_PRICES, type BillingInterval } from "./plans";
import { saveSubscription } from "./subscription";

/*
 * Paystack has no official Node SDK, so this talks to the REST API directly.
 * Docs: https://paystack.com/docs/api/
 */
const API = "https://api.paystack.co";

export function isPaystackConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_PLAN_PRO_MONTHLY && process.env.PAYSTACK_PLAN_PRO_YEARLY);
}

function secret() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  return key;
}

function planFor(interval: BillingInterval) {
  const plan = interval === "yearly" ? process.env.PAYSTACK_PLAN_PRO_YEARLY : process.env.PAYSTACK_PLAN_PRO_MONTHLY;
  if (!plan) throw new Error(`Paystack plan for ${interval} billing is not configured.`);
  return plan;
}

function intervalForPlan(code: string | undefined): BillingInterval | null {
  if (!code) return null;
  if (code === process.env.PAYSTACK_PLAN_PRO_YEARLY) return "yearly";
  if (code === process.env.PAYSTACK_PLAN_PRO_MONTHLY) return "monthly";
  return null;
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${secret()}`, "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!res.ok || !json?.status) throw new Error(`Paystack ${path} failed: ${json?.message ?? res.status}`);
  return json.data as T;
}

type PaystackPlan = { plan_code: string; interval?: string };
type PaystackSubscription = {
  subscription_code: string;
  email_token: string;
  status: "active" | "non-renewing" | "attention" | "completed" | "cancelled" | string;
  next_payment_date: string | null;
  createdAt?: string;
  plan?: PaystackPlan | number;
};
type PaystackCustomer = { customer_code: string; email: string; subscriptions?: PaystackSubscription[] };
type PaystackTransaction = {
  status: string;
  reference: string;
  metadata?: { userId?: string; interval?: string } | string | null;
  customer: { customer_code: string; email: string };
  plan?: string | PaystackPlan | null;
  plan_object?: PaystackPlan | null;
};

/** Starts a subscription checkout and returns the Paystack hosted payment page URL. */
export async function createPaystackCheckout(user: UserDoc, interval: BillingInterval, baseUrl: string): Promise<string> {
  const data = await call<{ authorization_url: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: {
      email: user.email,
      // Paystack takes the amount from the plan; this is sent in kobo as a fallback.
      amount: PRO_PRICES[interval].NGN * 100,
      currency: "NGN",
      plan: planFor(interval),
      callback_url: `${baseUrl}/api/billing/paystack/callback`,
      metadata: { userId: user._id.toHexString(), interval, cancel_action: `${baseUrl}/billing?checkout=cancelled` },
    },
  });
  return data.authorization_url;
}

function mapStatus(s: PaystackSubscription): { status: SubscriptionStatus; cancelAtPeriodEnd: boolean } {
  switch (s.status) {
    case "active":
      return { status: "active", cancelAtPeriodEnd: false };
    case "non-renewing":
      return { status: "active", cancelAtPeriodEnd: true };
    case "attention":
      return { status: "past_due", cancelAtPeriodEnd: false };
    default:
      return { status: "canceled", cancelAtPeriodEnd: false };
  }
}

const RANK: Record<string, number> = { active: 3, "non-renewing": 2, attention: 1 };

/** Re-reads the customer's subscriptions from Paystack and stores the most relevant one. */
export async function refreshPaystackSubscription(user: Pick<UserDoc, "_id" | "paystackCustomerCode" | "subscription">, fallbackInterval?: BillingInterval) {
  if (!user.paystackCustomerCode) return;
  const customer = await call<PaystackCustomer>(`/customer/${encodeURIComponent(user.paystackCustomerCode)}`);
  const subs = (customer.subscriptions ?? [])
    .filter((s) => {
      const code = typeof s.plan === "object" ? s.plan?.plan_code : undefined;
      return code === undefined || intervalForPlan(code) !== null;
    })
    .sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || Date.parse(b.createdAt ?? "0") - Date.parse(a.createdAt ?? "0"));
  const sub = subs[0];

  if (!sub) {
    // The charge can succeed a moment before Paystack creates the subscription. Grant the
    // paid period provisionally; the subscription.create webhook replaces this record.
    if (fallbackInterval) {
      const days = fallbackInterval === "yearly" ? 366 : 31;
      await saveSubscription(user._id, {
        provider: "paystack",
        status: "active",
        interval: fallbackInterval,
        currentPeriodEnd: new Date(Date.now() + days * 86_400_000),
        cancelAtPeriodEnd: false,
        subscriptionId: null,
        emailToken: null,
      });
    }
    return;
  }

  const planCode = typeof sub.plan === "object" ? sub.plan?.plan_code : undefined;
  const { status, cancelAtPeriodEnd } = mapStatus(sub);
  await saveSubscription(user._id, {
    provider: "paystack",
    status,
    interval: intervalForPlan(planCode) ?? fallbackInterval ?? user.subscription?.interval ?? null,
    currentPeriodEnd: sub.next_payment_date ? new Date(sub.next_payment_date) : (user.subscription?.currentPeriodEnd ?? null),
    cancelAtPeriodEnd,
    subscriptionId: sub.subscription_code,
    emailToken: sub.email_token,
  });
}

function metadataOf(tx: PaystackTransaction): { userId?: string; interval?: string } {
  if (!tx.metadata) return {};
  if (typeof tx.metadata === "string") {
    try {
      return JSON.parse(tx.metadata) as { userId?: string; interval?: string };
    } catch {
      return {};
    }
  }
  return tx.metadata;
}

/**
 * Verifies a transaction reference (from the checkout callback or a charge.success webhook),
 * links the Paystack customer to the user, and refreshes their subscription.
 * Returns the user id the payment belonged to, or null if it didn't succeed.
 */
export async function confirmPaystackTransaction(reference: string, expectedUserId?: string): Promise<string | null> {
  const tx = await call<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (tx.status !== "success") return null;
  const meta = metadataOf(tx);
  if (!meta.userId || (expectedUserId && meta.userId !== expectedUserId)) return null;

  const users = await usersCollection();
  const _id = toObjectId(meta.userId);
  if (!_id) return null;
  const user = await users.findOneAndUpdate(
    { _id },
    { $set: { paystackCustomerCode: tx.customer.customer_code, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!user) return null;
  const interval = meta.interval === "yearly" || meta.interval === "monthly" ? meta.interval : undefined;
  await refreshPaystackSubscription(user, interval);
  return meta.userId;
}

/** Link to Paystack's hosted page where the customer can update their card or cancel. */
export async function createPaystackManageLink(user: UserDoc): Promise<string | null> {
  const code = user.subscription?.provider === "paystack" ? user.subscription.subscriptionId : null;
  if (!code) return null;
  const data = await call<{ link: string }>(`/subscription/${encodeURIComponent(code)}/manage/link`);
  return data.link;
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body, keyed by the secret key. */
export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  if (!signature || !process.env.PAYSTACK_SECRET_KEY) return false;
  const expected = createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Stops a subscription from renewing (used when the account is deleted). */
export async function disablePaystackSubscription(code: string, emailToken: string) {
  await call("/subscription/disable", { method: "POST", body: { code, token: emailToken } });
}
