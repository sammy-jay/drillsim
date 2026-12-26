import { getCurrentUserDoc } from "@/lib/auth/dal";
import { listMyWorkspaces, listWells } from "@/lib/workspace/server";

/** The signed-in user's workspaces, each with its well list (for the Well Plotter's picker). */
export async function GET() {
  const user = await getCurrentUserDoc();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const list = await listMyWorkspaces(user);
  const workspaces = await Promise.all(list.map(async (w) => ({ ...w, list: await listWells(user, w.id) })));
  return Response.json({ workspaces }, { headers: { "Cache-Control": "no-store" } });
}
