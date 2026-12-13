import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUserDoc } from "@/lib/auth/dal";
import { syncStripeCheckoutSession } from "@/lib/billing/stripe";

/** Stripe Checkout success URL. Syncs the subscription immediately, then shows the billing page. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUserDoc();
  const sessionId = request.nextUrl.searchParams.get("session_id");
  if (!user) return NextResponse.redirect(new URL("/login?next=/billing", request.url));

  let status = "pending";
  if (sessionId) {
    try {
      status = (await syncStripeCheckoutSession(sessionId, user._id.toHexString())) ? "success" : "pending";
    } catch (error) {
      console.error("[billing] stripe return sync failed", error);
    }
  }
  return NextResponse.redirect(new URL(`/billing?checkout=${status}`, request.url));
}
