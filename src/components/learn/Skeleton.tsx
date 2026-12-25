export function LearnSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-4 h-4 w-64 rounded bg-panel-3" />
      <div className="h-44 rounded-2xl border border-line bg-panel surface-3d" />
      <div className="mt-6 grid gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-line bg-panel surface-3d" />
        ))}
      </div>
    </div>
  );
}
