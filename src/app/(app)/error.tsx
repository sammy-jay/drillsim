"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { reportError } from "@/components/monitoring/report";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    reportError(error, "boundary");
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <div className="num text-[44px] font-semibold leading-none text-warning">Stuck pipe</div>
      <h1 className="mt-4 text-[20px] font-semibold text-ink">Something went wrong on this page</h1>
      <p className="mt-2 text-[14px] text-ink-2">
        Your saved progress is safe. Try again, and if it keeps happening reload the page.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[14px] font-semibold text-accent-ink hover:brightness-110"
      >
        <RotateCcw size={15} />
        Try again
      </button>
    </div>
  );
}
