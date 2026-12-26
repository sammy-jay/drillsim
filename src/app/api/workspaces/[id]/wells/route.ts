import { getCurrentUserDoc } from "@/lib/auth/dal";
import { LIMITS } from "@/lib/workspace/types";
import { WorkspaceError, saveWell } from "@/lib/workspace/server";

/** Share a well to the workspace, or update the shared copy when `wellId` is given. */
export async function POST(request: Request, ctx: RouteContext<"/api/workspaces/[id]/wells">) {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const raw = await request.text();
  if (raw.length > LIMITS.wellBytes + 20_000) return Response.json({ error: "This well is too large to share." }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  try {
    const wellId = await saveWell(user, id, body);
    return Response.json({ wellId });
  } catch (e) {
    if (e instanceof WorkspaceError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
