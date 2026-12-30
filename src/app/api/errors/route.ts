import { recordError } from "@/lib/monitoring/errors";
import { clientIp, hit } from "@/lib/security/rateLimit";
import { isDatabaseConfigured } from "@/lib/mongodb";

/** Browser error reports from ErrorReporter and the error pages. Always answers 204. */
export async function POST(request: Request) {
  const done = () => new Response(null, { status: 204 });
  if (!isDatabaseConfigured()) return done();
  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > 8000) return done();
  try {
    if (!(await hit(`client-error:${await clientIp()}`, 30, 10)).ok) return done();
    const b = JSON.parse(raw) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : undefined);
    const message = str(b.message);
    if (!message) return done();
    await recordError({
      source: "client",
      kind: str(b.kind) === "boundary" ? "boundary" : "window",
      path: str(b.path) ?? "",
      message,
      stack: str(b.stack),
      digest: str(b.digest),
    });
  } catch {
    // Malformed reports are dropped.
  }
  return done();
}
