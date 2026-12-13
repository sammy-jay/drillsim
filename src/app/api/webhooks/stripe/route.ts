import type Stripe from "stripe";
import { claimEvent, releaseEvent } from "@/lib/billing/subscription";
import { stripe, syncStripeSubscription } from "@/lib/billing/stripe";

/*
 * Stripe webhook endpoint: https://<your-domain>/api/webhooks/stripe
 * Subscribe to: checkout.session.completed, customer.subscription.created,
 * customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed
 */

function subscriptionIdOf(event: Stripe.Event): string | null {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return (event.data.object as Stripe.Subscription).id;
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription" || !session.subscription) return null;
      return typeof session.subscription === "string" ? session.subscription : session.subscription.id;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const sub = invoice.parent?.subscription_details?.subscription;
      if (!sub) return null;
      return typeof sub === "string" ? sub : sub.id;
    }
    default:
      return null;
  }
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return new Response("Webhook not configured", { status: 400 });

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const subscriptionId = subscriptionIdOf(event);
  if (!subscriptionId) return Response.json({ received: true, ignored: event.type });

  if (!(await claimEvent("stripe", event.id, event.type))) return Response.json({ received: true, duplicate: true });
  try {
    await syncStripeSubscription(subscriptionId);
  } catch (error) {
    await releaseEvent("stripe", event.id);
    console.error("[webhook] stripe handling failed", event.type, error);
    return new Response("Handler error", { status: 500 });
  }
  return Response.json({ received: true });
}
