"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Building2, Download, RefreshCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { Panel, cn } from "@/components/ui/Panel";
import { WELL_STATUS, type SharedWellData, type WellStatus, type WellSummary, type WorkspaceSummary } from "@/lib/workspace/types";

/** The shared copy the plotter's well came from (or was last shared to). */
export type WellLink = { ws: string; wsName: string; well: string; name: string; field: string; rig: string; status: WellStatus };

type Listed = WorkspaceSummary & { list: WellSummary[] };

const input = "h-9 w-full min-w-0 rounded-md border border-line bg-panel-2 px-2.5 text-[13px] text-ink outline-none focus:border-accent";

export async function fetchSharedWell(ws: string, well: string) {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(ws)}/wells/${encodeURIComponent(well)}`, { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { well?: WellSummary & { wsName: string; data: SharedWellData }; error?: string };
  if (!res.ok || !body.well) throw new Error(body.error ?? "Couldn't open that well.");
  return body.well;
}

export function PlotterShare({
  data,
  linked,
  onLinked,
  onOpen,
}: {
  data: SharedWellData;
  linked: WellLink | null;
  onLinked: (l: WellLink) => void;
  onOpen: (data: SharedWellData, link: WellLink) => void;
}) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Listed[] | null>(null);
  const [wsId, setWsId] = useState<string>(linked?.ws ?? "");
  const [meta, setMeta] = useState({ name: linked?.name ?? data.wellName, field: linked?.field ?? "", rig: linked?.rig ?? "", status: linked?.status ?? ("planned" as WellStatus) });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setMsg(null);
    try {
      const res = await fetch("/api/workspaces", { cache: "no-store" });
      const body = (await res.json()) as { workspaces?: Listed[]; error?: string };
      if (!res.ok || !body.workspaces) throw new Error(body.error ?? "Couldn't load your workspaces.");
      setList(body.workspaces);
      setWsId((cur) => (cur && body.workspaces!.some((w) => w.id === cur) ? cur : (body.workspaces![0]?.id ?? "")));
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't load your workspaces." });
    }
  }, []);

  const ws = list?.find((w) => w.id === wsId) ?? null;
  const updating = !!linked && linked.ws === wsId;

  const share = async (asNew: boolean) => {
    if (!ws) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/workspaces/${ws.id}/wells`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wellId: !asNew && updating ? linked!.well : undefined, ...meta, data }),
      });
      const body = (await res.json().catch(() => ({}))) as { wellId?: string; error?: string };
      if (!res.ok || !body.wellId) throw new Error(body.error ?? "Sharing failed.");
      onLinked({ ws: ws.id, wsName: ws.name, well: body.wellId, ...meta });
      setMsg({ ok: true, text: !asNew && updating ? `Updated in ${ws.name}.` : `Shared to ${ws.name}.` });
      void load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Sharing failed." });
    } finally {
      setBusy(false);
    }
  };

  const openWell = async (w: WellSummary) => {
    if (!ws) return;
    if (!window.confirm(`Open ${w.name}? It replaces the well on screen (export a CSV first if you need it).`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const full = await fetchSharedWell(ws.id, w.id);
      const link: WellLink = { ws: ws.id, wsName: ws.name, well: w.id, name: full.name, field: full.field, rig: full.rig, status: full.status };
      onOpen(full.data, link);
      setMeta({ name: full.name, field: full.field, rig: full.rig, status: full.status });
      setMsg({ ok: true, text: `Opened ${full.name} from ${ws.name}.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't open that well." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Company workspace"
      subtitle={linked ? `Linked to ${linked.name} in ${linked.wsName}` : "Share this well with your team, or open one they shared."}
      icon={<Building2 size={15} />}
      actions={
        <Button
          size="sm"
          variant={open ? "ghost" : "secondary"}
          onClick={() => {
            if (!open && list === null) void load();
            setOpen(!open);
          }}
        >
          {open ? "Close" : "Share or open"}
        </Button>
      }
    >
      {!open ? (
        <p className="text-[12.5px] text-ink-3">Survey, casing, tops, targets and imported logs go together, and every change is logged in the workspace.</p>
      ) : list === null && !msg ? (
        <p className="text-[12.5px] text-ink-3">Loading your workspaces…</p>
      ) : list && list.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-ink-2">
          You are not in a workspace yet.{" "}
          <Link href="/workspace" className="font-medium text-accent hover:underline">
            Create one
          </Link>{" "}
          or open an invite link from a colleague.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {list && (
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">Workspace</span>
              <select value={wsId} onChange={(e) => setWsId(e.target.value)} className={input}>
                {list.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.list.length} well{w.list.length === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">Well name</span>
              <input value={meta.name} maxLength={80} onChange={(e) => setMeta({ ...meta, name: e.target.value })} className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">Field</span>
              <input value={meta.field} maxLength={80} onChange={(e) => setMeta({ ...meta, field: e.target.value })} className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">Rig</span>
              <input value={meta.rig} maxLength={80} onChange={(e) => setMeta({ ...meta, rig: e.target.value })} className={input} />
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-[12px] font-medium text-ink-2">Status</span>
              <select value={meta.status} onChange={(e) => setMeta({ ...meta, status: e.target.value as WellStatus })} className={input}>
                {WELL_STATUS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {updating && (
              <Button size="sm" variant="primary" onClick={() => void share(false)} disabled={busy || !ws}>
                <RefreshCw size={14} /> Update shared copy
              </Button>
            )}
            <Button size="sm" variant={updating ? "secondary" : "primary"} onClick={() => void share(true)} disabled={busy || !ws}>
              <Upload size={14} /> {updating ? "Share as a new well" : "Share to workspace"}
            </Button>
          </div>
          {msg && <p className={cn("text-[12.5px]", msg.ok ? "text-good-ink" : "text-critical")}>{msg.text}</p>}
          {ws && ws.list.length > 0 && (
            <div>
              <div className="mb-1 text-[12px] font-medium text-ink-3">Wells in {ws.name}</div>
              <ul className="scroll-thin flex max-h-64 flex-col gap-1 overflow-y-auto">
                {ws.list.map((w) => (
                  <li key={w.id} className={cn("flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5", linked?.well === w.id && "border-accent-line")}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-ink">{w.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-3">
                        {WELL_STATUS.find((s) => s.id === w.status)?.label} · {w.updatedByName}
                      </span>
                    </span>
                    <button type="button" disabled={busy} onClick={() => void openWell(w)} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-ink-2 hover:bg-panel-3 hover:text-ink">
                      <Download size={13} /> Open
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
