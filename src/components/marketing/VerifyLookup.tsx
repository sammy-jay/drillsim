"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

/** Type a certificate ID and open its check page. */
export function VerifyLookup({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim();
        // Tidy the usual typing variations so the address reads like the printed ID.
        const s = c.toUpperCase().replace(/[\s-]/g, "").replace(/^DS/, "");
        const id = s.length === 12 ? `DS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}` : c;
        if (c) router.push(`/verify/${encodeURIComponent(id)}`);
      }}
    >
      <label className="well-3d flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 focus-within:border-accent">
        <Search size={15} className="shrink-0 text-ink-3" />
        <span className="sr-only">Certificate ID</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="DS-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
          className="num h-full w-full bg-transparent text-[14.5px] uppercase tracking-wide text-ink outline-none placeholder:normal-case placeholder:text-ink-3"
        />
      </label>
      <button className="btn-3d h-11 shrink-0 rounded-lg px-4 text-[14px] font-semibold">Check</button>
    </form>
  );
}
