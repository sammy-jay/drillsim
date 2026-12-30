"use client";

import { useEffect } from "react";
import { reportError } from "@/components/monitoring/report";

/** Last-resort error page when the root layout itself fails. Plain styles: the app CSS may be missing. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error, "boundary"), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#0b0c0e", color: "#f2f2ef", display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>DrillSim hit a problem</h1>
          <p style={{ color: "#b5b5ae", lineHeight: 1.5, margin: "0 0 20px" }}>Your saved progress is safe. Please try again.</p>
          <button onClick={reset} style={{ background: "#ff7a33", color: "#160a03", border: 0, borderRadius: 10, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
