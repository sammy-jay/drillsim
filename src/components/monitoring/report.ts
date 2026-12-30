/** Sends a browser error to the error log. Each distinct message is sent once per page load. */
const sent = new Set<string>();

const NOISE = [/ResizeObserver loop/i, /chrome-extension:|moz-extension:|safari-extension:/i, /^Script error\.?$/i, /Load failed|Failed to fetch|NetworkError/i];

export function reportError(err: unknown, kind: "window" | "boundary" = "window") {
  try {
    const e = err as { message?: unknown; stack?: unknown; digest?: unknown };
    const message = typeof e?.message === "string" ? e.message : String(err);
    const stack = typeof e?.stack === "string" ? e.stack : "";
    if (!message || NOISE.some((re) => re.test(message) || re.test(stack)) || sent.has(message) || sent.size >= 10) return;
    sent.add(message);
    const body = JSON.stringify({ kind, message, stack: stack.slice(0, 3000), digest: typeof e?.digest === "string" ? e.digest : undefined, path: location.pathname });
    if (!navigator.sendBeacon?.("/api/errors", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/errors", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
    }
  } catch {
    // Reporting must never cause an error of its own.
  }
}
