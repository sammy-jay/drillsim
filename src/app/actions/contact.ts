"use server";

import * as z from "zod";
import type { FormState } from "@/lib/auth/definitions";
import { getDb, isDatabaseConfigured } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth/dal";
import { clientIp, hitAll, tooMany } from "@/lib/security/rateLimit";
import { sendEmail } from "@/lib/email/send";
import { contactEmail } from "@/lib/email/templates";
import { COMPANY } from "@/lib/site/company";
import { ContactSchema, TOPICS } from "@/lib/site/contact";

/*
 * The contact form. Every message is stored (contactRequests) so none is lost if email is down,
 * and forwarded to CONTACT_EMAIL with the sender as reply-to.
 */
export async function sendContact(_state: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(["name", "email", "topic", "organisation", "teamSize", "message"].map((k) => [k, String(formData.get(k) ?? "")]));
  // Bots fill every field, people never see this one.
  if (String(formData.get("website") ?? "")) return { ok: true, message: "Thanks, your message is on its way." };
  const parsed = ContactSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };
  if (!isDatabaseConfigured()) return { message: "The contact form isn't available yet.", values };

  try {
    const limit = await hitAll([
      [`contact:ip:${await clientIp()}`, 5, 60],
      [`contact:email:${parsed.data.email.toLowerCase()}`, 5, 24 * 60],
    ]);
    if (!limit.ok) return { message: tooMany(limit), values };
    const user = await getCurrentUser();
    const topic = TOPICS.find((t) => t.id === parsed.data.topic)!.label;
    await (await getDb()).collection("contactRequests").insertOne({
      ...parsed.data,
      email: parsed.data.email.toLowerCase(),
      userId: user?.id ?? null,
      createdAt: new Date(),
      handled: false,
    });
    if (COMPANY.email) await sendEmail(contactEmail(COMPANY.email, { ...parsed.data, topic }));
    else console.warn("[contact] CONTACT_EMAIL is not set; message stored in contactRequests only.");
  } catch (error) {
    console.error("[contact] failed", error);
    return { message: "We couldn't send your message just now. Please try again in a moment.", values };
  }
  return { ok: true, message: "Thanks, your message is on its way. We usually reply within one working day." };
}
