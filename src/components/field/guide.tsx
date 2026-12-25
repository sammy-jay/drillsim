"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Crosshair, Lightbulb, Search, TriangleAlert, X } from "lucide-react";
import { AREAS, areaLabel, equip, equipmentFor, type EquipArea } from "@/lib/field/equipment";
import type { Env } from "@/lib/field/model";
import { cn } from "@/components/ui/Panel";
import { Glass } from "./hud";
import { HudButton } from "./controls";

/** Side sheet with every tool and piece of equipment in the scene, searchable, with detail pages. */
export function EquipGuide({
  env,
  id,
  onId,
  onClose,
  onShow,
}: {
  env: Env;
  id: string | null;
  onId: (id: string | null) => void;
  onClose: () => void;
  /** Fly the camera to the item. Returns false if it is not in the scene right now. */
  onShow: (id: string) => boolean;
}) {
  const [q, setQ] = useState("");
  const [area, setArea] = useState<EquipArea | "all">("all");
  const [missing, setMissing] = useState<string | null>(null);
  const all = useMemo(() => equipmentFor(env), [env]);
  const item = id ? equip(id) : undefined;

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    const hit = all.filter(
      (e) =>
        (area === "all" || e.area === area) &&
        (!t || e.name.toLowerCase().includes(t) || e.aka?.toLowerCase().includes(t) || e.summary.toLowerCase().includes(t)),
    );
    return AREAS.map((a) => ({ ...a, items: hit.filter((e) => e.area === a.id) })).filter((g) => g.items.length);
  }, [all, q, area]);
  const used = useMemo(() => AREAS.filter((a) => all.some((e) => e.area === a.id)), [all]);

  return (
    <Glass className="flex max-h-full w-full flex-col overflow-hidden sm:w-[400px]">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        {item ? (
          <HudButton title="Back to the list" className="px-1.5" onClick={() => onId(null)}>
            <ArrowLeft className="size-3.5" />
          </HudButton>
        ) : (
          <BookOpen className="size-4 text-[#ff9a5c]" />
        )}
        <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{item ? areaLabel(item.area) : "Equipment guide"}</div>
        <HudButton title="Close (E)" className="px-1.5" onClick={onClose}>
          <X className="size-3.5" />
        </HudButton>
      </div>

      {item ? (
        <div key={item.id} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-[12.5px] leading-relaxed">
          <h2 className="text-[17px] leading-snug font-semibold text-white">{item.name}</h2>
          {item.aka && <div className="mt-0.5 text-[11.5px] text-white/50">Also called {item.aka.toLowerCase()}</div>}
          <p className="mt-2 text-[13px] text-white/85">{item.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <HudButton
              tone="accent"
              className="px-2.5 py-1"
              onClick={() => {
                const ok = onShow(item.id);
                setMissing(ok ? null : item.id);
              }}
            >
              <Crosshair className="size-3.5" /> Show in 3D
            </HudButton>
            {missing === item.id && <span className="text-[11.5px] text-white/50">Not on location at this stage.</span>}
          </div>

          <h3 className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-white/45 uppercase">How it works</h3>
          {item.how.map((p, i) => (
            <p key={i} className="mt-1.5 text-white/75">
              {p}
            </p>
          ))}

          {item.specs && (
            <>
              <h3 className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-white/45 uppercase">Key figures</h3>
              <dl className="mt-1.5 overflow-hidden rounded-lg border border-white/10">
                {item.specs.map(([k, v], i) => (
                  <div key={k} className={cn("grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 px-2.5 py-1.5", i % 2 === 0 && "bg-white/[0.04]")}>
                    <dt className="text-white/55">{k}</dt>
                    <dd className="font-mono text-[11.5px] text-white/90">{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {item.here && (
            <div className="mt-4 flex gap-2 rounded-lg border border-[#ff7a33]/25 bg-[#ff7a33]/10 px-3 py-2">
              <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-[#ff9a5c]" />
              <div>
                <div className="text-[11px] font-semibold tracking-[0.12em] text-[#ffb489] uppercase">In this campaign</div>
                <p className="mt-0.5 text-white/80">{item.here}</p>
              </div>
            </div>
          )}

          {item.watch && (
            <>
              <h3 className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-white/45 uppercase">Watch for</h3>
              <ul className="mt-1.5 space-y-1.5">
                {item.watch.map((w) => (
                  <li key={w} className="flex gap-2 text-white/75">
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[#ffc14d]" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {item.related && (
            <>
              <h3 className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-white/45 uppercase">Related</h3>
              <div className="mt-1.5 flex flex-wrap gap-1.5 pb-1">
                {item.related
                  .map((r) => equip(r))
                  .filter((r) => r !== undefined)
                  .map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onId(r.id)}
                      className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11.5px] text-white/80 hover:border-[#ff7a33]/50 hover:text-white"
                    >
                      {r.name}
                    </button>
                  ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-2 border-b border-white/10 px-3 py-2">
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 focus-within:border-[#ff7a33]/50">
              <Search className="size-3.5 text-white/40" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search tools, equipment, rocks…"
                aria-label="Search the equipment guide"
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white outline-none placeholder:text-white/35"
              />
            </label>
            <div className="flex flex-wrap gap-1">
              {[{ id: "all" as const, label: "All" }, ...used].map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setArea(a.id)}
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-[10.5px] font-medium",
                    area === a.id ? "bg-[#ff7a33] text-[#160a03]" : "bg-white/[0.07] text-white/65 hover:text-white",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {groups.map((g) => (
              <section key={g.id} className="mb-2">
                <div className="px-1.5 pb-1 text-[10.5px] font-semibold tracking-[0.14em] text-white/40 uppercase">{g.label}</div>
                {g.items.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onId(e.id)}
                    className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.07]"
                  >
                    <div className="text-[12.5px] font-medium text-white/90">{e.name}</div>
                    <div className="line-clamp-1 text-[11.5px] text-white/50">{e.summary}</div>
                  </button>
                ))}
              </section>
            ))}
            {!groups.length && <div className="px-2 py-6 text-center text-[12px] text-white/45">Nothing matches “{q}”.</div>}
          </div>
          <div className="border-t border-white/10 px-3 py-2 text-[11px] text-white/45">Tip: click any label marked ⓘ, or click equipment in the scene.</div>
        </>
      )}
    </Glass>
  );
}
