import { createHash } from "node:crypto";
import { usersCollection } from "@/lib/auth/users";
import { claimEvent, releaseEvent } from "@/lib/billing/subscription";
import { confirmPaystackTransaction, refreshPaystackSubscription, verifyPaystackSignature } from "@/lib/billing/paystack";

/*
 * Paystack webhook endpoint: https://<your-domain>/api/webhooks/paystack
 * Set it under Settings → API Keys & Webhooks in the Paystack dashboard.
 * Handled: charge.success, subscription.create, subscription.not_renew, subscription.disable,
 * invoice.create, invoice.update, invoice.payment_failed
 */

type PaystackEvent = {
  event: string;
  data: {
    id?: number | string;
    reference?: string;
    customer?: { customer_code?: string };
    plan?: unknown;
    metadata?: unknown;
  };
};

const SUBSCRIPTION_EVENTS = new Set([
  "subscription.create",
  "subscription.not_renew",
  "subscription.disable",
  "subscription.expiring_cards",
  "invoice.create",
  "invoice.update",
  "invoice.payment_failed",
]);

export async function POST(request: Request) {
  const body = await request.text();
  if (!verifyPaystackSignature(body, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(body) as PaystackEvent;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  const relevant = event.event === "charge.success" || SUBSCRIPTION_EVENTS.has(event.event);
  if (!relevant) return Response.json({ received: true, ignored: event.event });

  // Paystack events carry no event id, so the signed body itself identifies a delivery.
  const id = createHash("sha256").update(body).digest("hex");
  if (!(await claimEvent("paystack", id, event.event))) return Response.json({ received: true, duplicate: true });

  try {
    let handled = false;
    if (event.event === "charge.success" && event.data.reference) {
      // First payment: links the customer to the user via the checkout metadata, then refreshes.
      handled = (await confirmPaystackTransaction(event.data.reference)) !== null;
    }
    // Renewals and subscription changes: find the user by their Paystack customer code.
    const code = event.data.customer?.customer_code;
    if (code && !handled) {
      const user = await (await usersCollection()).findOne({ paystackCustomerCode: code });
      if (user) await refreshPaystackSubscription(user);
    }
  } catch (error) {
    await releaseEvent("paystack", id);
    console.error("[webhook] paystack handling failed", event.event, error);
    return new Response("Handler error", { status: 500 });
  }
  return Response.json({ received: true });
}
