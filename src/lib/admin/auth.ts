import "server-only";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserDoc } from "@/lib/auth/dal";
import { isVerified, type UserDoc } from "@/lib/auth/users";

/*
 * Super admins are the addresses listed in ADMIN_EMAILS (comma-separated), and only once that
 * address is confirmed. Keeping the list in the server environment means no form, database
 * edit or bug in the app can make someone an admin.
 */

export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export const isAdminEmail = (email: string) => adminEmails().has(email.trim().toLowerCase());

export const isAdmin = (doc: Pick<UserDoc, "email" | "emailVerifiedAt">) => isAdminEmail(doc.email) && isVerified(doc);

/**
 * The signed-in admin, for admin pages and actions. Visitors without a session go to sign in;
 * signed-in non-admins get a 404, so the admin area doesn't reveal itself.
 */
export async function requireAdmin(next = "/admin"): Promise<UserDoc> {
  const doc = await getCurrentUserDoc();
  if (!doc) redirect(`/api/auth/signout?next=${encodeURIComponent(next)}`);
  if (!isAdmin(doc)) notFound();
  return doc;
}
