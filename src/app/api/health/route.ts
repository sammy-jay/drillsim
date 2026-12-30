import { getDb, isDatabaseConfigured } from "@/lib/mongodb";

/**
 * For uptime monitors: 200 when the app and its database answer, 503 when the database doesn't.
 * Shows no configuration or data.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!isDatabaseConfigured()) return Response.json({ status: "degraded", database: "not configured" }, { status: 503, headers });
  try {
    const ping = (await getDb()).command({ ping: 1 });
    await Promise.race([ping, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))]);
    return Response.json({ status: "ok", database: "ok" }, { headers });
  } catch {
    return Response.json({ status: "degraded", database: "unreachable" }, { status: 503, headers });
  }
}
