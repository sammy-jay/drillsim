"use server";

import { redirect } from "next/navigation";
import { requireUserDoc } from "@/lib/auth/dal";
import { getBaseUrl, getRequestCountry } from "@/lib/auth/geo";
import { VERIFY_FIRST, isVerified, planOf } from "@/lib/auth/users";
import { isInterval, providerForCountry, type BillingProvider } from "@/lib/billing/plans";
import { createPaystackCheckout, createPaystackManageLink, isPaystackConfigured } from "@/lib/billing/paystack";
import { createStripeCheckout, createStripePortal, isStripeConfigured } from "@/lib/billing/stripe";

export type BillingState = { message?: string } | undefined;

/**
 * Nigeria → Paystack (NGN); everywhere else → Stripe (USD).
 * The visitor's detected location wins; the country on their profile is the fallback.
 */
async function resolveProvider(profileCountry: string | null): Promise<BillingProvider> {
  return providerForCountry((await getRequestCountry()) ?? profileCountry);
}

export async function startCheckout(_state: BillingState, formData: FormData): Promise<BillingState> {
  const user = await requireUserDoc("/billing");
  const interval = formData.get("interval");
  if (!isInterval(interval)) return { message: "Choose monthly or yearly billing." };
  if (!isVerified(user)) return { message: VERIFY_FIRST };
  if (planOf(user.subscription) === "pro") return { message: "You already have DrillSim Pro. Use “Manage billing” to change your plan." };

  const provider = await resolveProvider(user.country);
  let url: string;
  try {
    const base = await getBaseUrl();
    if (provider === "paystack") {
      if (!isPaystackConfigured()) return { message: "Paystack payments are not configured yet. Please check back soon." };
      url = await createPaystackCheckout(user, interval, base);
    } else {
      if (!isStripeConfigured()) return { message: "Card payments are not configured yet. Please check back soon." };
      url = await createStripeCheckout(user, interval, base);
    }
  } catch (error) {
    console.error("[billing] checkout failed", error);
    return { message: "We couldn't start checkout. Please try again in a moment." };
  }
  redirect(url);
}

export async function manageBilling(): Promise<BillingState> {
  const user = await requireUserDoc("/billing");
  const provider = user.subscription?.provider;
  let url: string | null = null;
  try {
    const base = await getBaseUrl();
    if (provider === "stripe" && isStripeConfigured()) url = await createStripePortal(user, base);
    if (provider === "paystack" && isPaystackConfigured()) url = await createPaystackManageLink(user);
  } catch (error) {
    console.error("[billing] manage link failed", error);
  }
  if (!url) return { message: "We couldn't open billing management right now. Please try again or contact support." };
  redirect(url);
}
