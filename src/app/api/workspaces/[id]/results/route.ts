import { getCurrentUserDoc } from "@/lib/auth/dal";
import { WorkspaceError, saveResult } from "@/lib/workspace/server";

/** Send a training result (or a Field Life session) to the workspace's instructor view. */
export async function POST(request: Request, ctx: RouteContext<"/api/workspaces/[id]/results">) {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const raw = await request.text();
  if (raw.length > 20_000) return Response.json({ error: "Result too large." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  try {
    const resultId = await saveResult(user, id, body);
    return Response.json({ resultId });
  } catch (e) {
    if (e instanceof WorkspaceError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
