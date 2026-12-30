import type { NextRequest } from "next/server";
import { getCurrentUserDoc } from "@/lib/auth/dal";
import { WorkspaceError, exportResults } from "@/lib/workspace/server";
import { attemptsCsv, dayBound, summaryCsv } from "@/lib/training/export";
import { hit } from "@/lib/security/rateLimit";

/**
 * Training results as CSV: ?kind=attempts (one row per attempt, the default) or ?kind=summary
 * (one row per trainee), optionally limited to ?from=YYYY-MM-DD&to=YYYY-MM-DD.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/workspaces/[id]/results/export">) {
  const sp = request.nextUrl.searchParams;
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const limit = await hit(`results-export:${user._id.toHexString()}`, 60, 60);
  if (!limit.ok) return Response.json({ error: `Too many downloads. Try again in ${limit.retryMinutes} minutes.` }, { status: 429 });
  try {
    const kind = sp.get("kind") === "summary" ? "summary" : "attempts";
    const data = await exportResults(user, id, { from: dayBound(sp.get("from")), to: dayBound(sp.get("to"), true) });
    const csv = kind === "summary" ? summaryCsv(data.results, data.people) : attemptsCsv(data.results, data.people);
    const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "workspace";
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-training-${kind}-${day}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof WorkspaceError) return Response.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
