/** Placeholder while an admin page's data loads. */
export function AdminLoading({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy aria-label="Loading">
      <div className="h-7 w-48 animate-pulse rounded bg-panel-3" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-panel-3" />
      <div className="mt-6 space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-10 animate-pulse rounded-lg border border-line bg-panel-2" />
        ))}
      </div>
    </div>
  );
}
