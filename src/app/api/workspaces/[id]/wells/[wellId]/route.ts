import { getCurrentUserDoc } from "@/lib/auth/dal";
import { WorkspaceError, getWell } from "@/lib/workspace/server";

/** One shared well with its survey, casing, tops and logs. */
export async function GET(_request: Request, ctx: RouteContext<"/api/workspaces/[id]/wells/[wellId]">) {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { id, wellId } = await ctx.params;
  try {
    const well = await getWell(user, id, wellId);
    if (!well) return Response.json({ error: "Well not found" }, { status: 404 });
    return Response.json({ well }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof WorkspaceError) return Response.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
