import "server-only";
import { appendFile } from "fs/promises";

/*
 * Outgoing email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * Needs RESEND_API_KEY and EMAIL_FROM (an address on a domain verified in Resend).
 *
 * Until those are set, development prints each email to the server console so the links can be
 * followed by hand; production logs that nothing was sent.
 */

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Sends one email. Never throws: returns false when it could not be sent. */
export async function sendEmail(mail: Email): Promise<boolean> {
  // End-to-end tests read the links from a file instead of an inbox. Never in production.
  const outbox = process.env.EMAIL_OUTBOX_FILE;
  if (outbox && process.env.NODE_ENV !== "production") {
    await appendFile(outbox, JSON.stringify({ to: mail.to, subject: mail.subject, text: mail.text, at: new Date().toISOString() }) + "\n").catch(() => {});
    return true;
  }
  if (!isEmailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[email:dev] Email is not configured, so this was not sent.\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
      return true;
    }
    console.error("[email] RESEND_API_KEY / EMAIL_FROM are not set; an email was not sent:", mail.subject);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[email] send failed", res.status, (await res.text().catch(() => "")).slice(0, 300));
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] send failed", error);
    return false;
  }
}
