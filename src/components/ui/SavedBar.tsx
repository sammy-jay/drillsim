"use client";

import { useEffect, useState } from "react";
import { CloudCheck, RotateCcw } from "lucide-react";
import { resetSaved, useSavedAt, type EngTool } from "@/lib/saved";
import { cn } from "./Panel";

/** Save status for an engineering tool, with a two-step reset to its default inputs. */
export function SavedBar({ tool, className }: { tool: EngTool; className?: string }) {
  const at = useSavedAt(tool);
  const [confirm, setConfirm] = useState(false);

  // The confirmation lapses after a few seconds.
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 4000);
    return () => clearTimeout(t);
  }, [confirm]);

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-ink-3", className)} role="status" aria-live="polite">
      <span className="inline-flex items-center gap-1.5">
        <CloudCheck size={14} className={at ? "text-good-ink" : "text-ink-3"} aria-hidden />
        {at ? (
          <>
            Saved to your account
            <span className="num text-ink-2">
              {new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
          </>
        ) : (
          "Default inputs. Your changes save automatically."
        )}
      </span>
      {at !== null && (
        <button
          type="button"
          onClick={() => {
            if (!confirm) return setConfirm(true);
            resetSaved(tool);
            setConfirm(false);
          }}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium",
            confirm ? "bg-[color-mix(in_oklab,var(--critical)_14%,transparent)] text-critical-ink" : "btn-glass text-ink-2",
          )}
        >
          <RotateCcw size={13} aria-hidden />
          {confirm ? "Click again to reset all inputs" : "Reset to defaults"}
        </button>
      )}
    </div>
  );
}
