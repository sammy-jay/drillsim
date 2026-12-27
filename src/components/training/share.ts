import { readStore } from "@/lib/localStore";
import { SHARE_KEY, type ResultInput } from "@/lib/training/results";

/** The workspace this browser sends training results to, if one was chosen. */
export type ShareTarget = { id: string; name: string };

export function shareTarget(): ShareTarget | null {
  const v = readStore(SHARE_KEY) as Partial<ShareTarget> | null | undefined;
  return v && typeof v.id === "string" && typeof v.name === "string" ? { id: v.id, name: v.name } : null;
}

/** Send a result to the chosen workspace. Resolves with what happened, never throws. */
export async function sendResult(r: ResultInput, to: ShareTarget | null = shareTarget()): Promise<{ ok: boolean; text: string }> {
  if (!to) return { ok: false, text: "Not sent: no workspace chosen." };
  try {
    const res = await fetch(`/api/workspaces/${encodeURIComponent(to.id)}/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
      keepalive: true,
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, text: body.error ?? `Not sent (${res.status}).` };
    return { ok: true, text: `Sent to ${to.name}.` };
  } catch {
    return { ok: false, text: "Not sent: you seem to be offline." };
  }
}

export type WorkspaceChoice = { id: string; name: string; role: string };

export async function myWorkspaces(): Promise<WorkspaceChoice[] | null> {
  try {
    const res = await fetch("/api/workspaces", { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { workspaces?: { id: string; name: string; role: string }[] };
    return (body.workspaces ?? []).map((w) => ({ id: w.id, name: w.name, role: w.role }));
  } catch {
    return null;
  }
}
