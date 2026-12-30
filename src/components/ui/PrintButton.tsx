"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-3d inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13.5px] font-semibold print:hidden"
    >
      <Printer size={15} /> {label}
    </button>
  );
}
