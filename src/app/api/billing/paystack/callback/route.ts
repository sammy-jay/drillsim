import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUserDoc } from "@/lib/auth/dal";
import { confirmPaystackTransaction } from "@/lib/billing/paystack";

/** Paystack checkout callback (?reference=…). Verifies the payment server-side, then shows billing. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUserDoc();
  if (!user) return NextResponse.redirect(new URL("/login?next=/billing", request.url));

  const reference = request.nextUrl.searchParams.get("reference") ?? request.nextUrl.searchParams.get("trxref");
  let status = "pending";
  if (reference) {
    try {
      status = (await confirmPaystackTransaction(reference, user._id.toHexString())) ? "success" : "failed";
    } catch (error) {
      console.error("[billing] paystack verify failed", error);
    }
  }
  return NextResponse.redirect(new URL(`/billing?checkout=${status}`, request.url));
}
