import { getCurrentUser, getCurrentUserDoc } from "@/lib/auth/dal";
import { syncCertificates } from "@/lib/learn/certificates";
import { requiresPro } from "@/lib/billing/paywall";
import { hit } from "@/lib/security/rateLimit";
import { getBaseUrl } from "@/lib/auth/geo";

/**
 * The signed-in user's certificates. POST issues any newly earned ones from the exam results
 * saved to the account (the browser saves them first), then lists them all.
 */
export async function POST() {
  const [doc, user] = await Promise.all([getCurrentUserDoc(), getCurrentUser()]);
  if (!doc || !user) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (requiresPro("certificates") && user.plan !== "pro") return Response.json({ error: "Certificates are part of Pro." }, { status: 403 });
  const limit = await hit(`certs:${user.id}`, 60, 60);
  if (!limit.ok) return Response.json({ error: "Too many requests." }, { status: 429 });
  return Response.json({ name: doc.name, verifyBase: `${await getBaseUrl()}/verify`, certificates: await syncCertificates(doc) });
}
