import type { Instrumentation } from "next";

/** Server errors go to the error log (Node.js runtime only; the proxy's edge errors are skipped). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.MONGODB_URI) return;
  const { recordError } = await import("@/lib/monitoring/errors");
  const e = err as { message?: unknown; stack?: unknown; digest?: unknown };
  await recordError({
    source: "server",
    kind: context.routeType,
    path: request.path,
    message: typeof e?.message === "string" ? e.message : String(err),
    stack: typeof e?.stack === "string" ? e.stack : undefined,
    digest: typeof e?.digest === "string" ? e.digest : undefined,
  });
};
