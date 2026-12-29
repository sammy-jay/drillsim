import "server-only";
import { getBaseUrl } from "@/lib/auth/geo";
import { createEmailToken } from "@/lib/auth/emailTokens";
import { sendEmail } from "@/lib/email/send";
import { verifyEmail } from "@/lib/email/templates";
import type { UserDoc } from "./users";

/** Emails a fresh confirmation link. Returns false when the email could not be sent. */
export async function sendVerification(user: Pick<UserDoc, "_id" | "email" | "name">) {
  const token = await createEmailToken(user._id, "verify");
  const url = `${await getBaseUrl()}/api/auth/verify?token=${token}`;
  return sendEmail(verifyEmail(user.email, user.name, url));
}
