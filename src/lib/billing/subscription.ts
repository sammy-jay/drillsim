import "server-only";
import { MongoServerError, type ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { usersCollection, type UserDoc } from "@/lib/auth/users";
import type { SubscriptionRecord } from "@/lib/auth/types";

/** Writes the subscription snapshot (and optionally a provider customer id) onto the user. */
export async function saveSubscription(
  userId: ObjectId,
  record: Omit<SubscriptionRecord, "updatedAt">,
  extra: Partial<Pick<UserDoc, "stripeCustomerId" | "paystackCustomerCode">> = {},
) {
  await (await usersCollection()).updateOne(
    { _id: userId },
    { $set: { subscription: { ...record, updatedAt: new Date() }, ...extra, updatedAt: new Date() } },
  );
}

/*
 * Webhook de-duplication. Providers retry deliveries, so each event id is claimed once.
 * If handling fails the claim is released so the provider's retry is processed.
 */
type BillingEvent = { _id: string; provider: string; type: string; createdAt: Date };

export async function claimEvent(provider: string, id: string, type: string): Promise<boolean> {
  try {
    await (await getDb()).collection<BillingEvent>("billingEvents").insertOne({ _id: `${provider}:${id}`, provider, type, createdAt: new Date() });
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return false;
    throw error;
  }
}

export async function releaseEvent(provider: string, id: string) {
  await (await getDb()).collection<BillingEvent>("billingEvents").deleteOne({ _id: `${provider}:${id}` });
}
