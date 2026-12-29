import "server-only";
import Stripe from "stripe";
import { usersCollection, toObjectId, type UserDoc } from "@/lib/auth/users";
import type { SubscriptionStatus } from "@/lib/auth/types";
import type { BillingInterval } from "./plans";
import { saveSubscription } from "./subscription";

let client: Stripe | null = null;

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_PRO_MONTHLY && process.env.STRIPE_PRICE_PRO_YEARLY);
}

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured.");
  client ??= new Stripe(key);
  return client;
}

function priceFor(interval: BillingInterval) {
  const price = interval === "yearly" ? process.env.STRIPE_PRICE_PRO_YEARLY : process.env.STRIPE_PRICE_PRO_MONTHLY;
  if (!price) throw new Error(`Stripe price for ${interval} billing is not configured.`);
  return price;
}

async function ensureCustomer(user: UserDoc): Promise<string> {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await stripe().customers.create(
    { email: user.email, name: user.name, metadata: { userId: user._id.toHexString() } },
    { idempotencyKey: `customer-${user._id.toHexString()}` },
  );
  await (await usersCollection()).updateOne({ _id: user._id }, { $set: { stripeCustomerId: customer.id } });
  return customer.id;
}

export async function createStripeCheckout(user: UserDoc, interval: BillingInterval, baseUrl: string): Promise<string> {
  const customer = await ensureCustomer(user);
  const userId = user._id.toHexString();
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: userId,
    line_items: [{ price: priceFor(interval), quantity: 1 }],
    allow_promotion_codes: true,
    metadata: { userId, interval },
    subscription_data: { metadata: { userId, interval } },
    success_url: `${baseUrl}/api/billing/stripe/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/billing?checkout=cancelled`,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return session.url;
}

export async function createStripePortal(user: UserDoc, baseUrl: string): Promise<string> {
  const customer = await ensureCustomer(user);
  const portal = await stripe().billingPortal.sessions.create({ customer, return_url: `${baseUrl}/billing` });
  return portal.url;
}

const STRIPE_STATUS: Record<string, SubscriptionStatus> = {
  active: "active",
  trialing: "trialing",
  past_due: "past_due",
  canceled: "canceled",
  unpaid: "unpaid",
  paused: "paused",
  incomplete: "incomplete",
  incomplete_expired: "incomplete",
};

function mapStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  return STRIPE_STATUS[status] ?? "incomplete";
}

/** Copies a Stripe subscription onto the matching user. Safe to call repeatedly and out of order. */
export async function syncStripeSubscription(subscriptionOrId: string | Stripe.Subscription) {
  // Always re-read from Stripe so retried or out-of-order webhooks converge on the latest state.
  const id = typeof subscriptionOrId === "string" ? subscriptionOrId : subscriptionOrId.id;
  const sub = await stripe().subscriptions.retrieve(id);
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const users = await usersCollection();
  const metaId = toObjectId(sub.metadata?.userId ?? "");
  const user = (metaId && (await users.findOne({ _id: metaId }))) || (await users.findOne({ stripeCustomerId: customerId }));
  if (!user) return null;

  // A newer live subscription on the same user wins over a stale cancelled one.
  if (user.subscription?.provider === "stripe" && user.subscription.subscriptionId && user.subscription.subscriptionId !== sub.id) {
    const current = user.subscription;
    const currentLive = current.status === "active" || current.status === "trialing" || current.status === "past_due";
    if (currentLive && (sub.status === "canceled" || sub.status === "incomplete_expired")) return user._id;
  }

  const item = sub.items.data[0];
  const recurring = item?.price.recurring?.interval;
  const interval: BillingInterval | null = recurring === "year" ? "yearly" : recurring === "month" ? "monthly" : null;
  const periodEnd = sub.status === "canceled" && sub.ended_at ? sub.ended_at : item?.current_period_end;

  await saveSubscription(
    user._id,
    {
      provider: "stripe",
      status: mapStatus(sub.status),
      interval,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end || sub.cancel_at !== null,
      subscriptionId: sub.id,
    },
    { stripeCustomerId: customerId },
  );
  return user._id;
}

/** Used by the checkout return URL so the plan is active before the webhook arrives. */
export async function syncStripeCheckoutSession(sessionId: string, expectedUserId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== expectedUserId) return false;
  if (session.status !== "complete" || !session.subscription) return false;
  await syncStripeSubscription(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
  return true;
}

/** Ends a subscription now (used when the account is deleted). A subscription Stripe no longer has counts as ended. */
export async function cancelStripeSubscription(subscriptionId: string) {
  try {
    await stripe().subscriptions.cancel(subscriptionId);
  } catch (error) {
    if ((error as { code?: string }).code === "resource_missing") return;
    throw error;
  }
}
