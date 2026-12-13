export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <div className="mb-1.5 h-3 w-20 animate-pulse rounded bg-panel-3" />
          <div className="h-10 animate-pulse rounded-lg border border-line bg-panel-2" />
        </div>
      ))}
      <div className="h-10 animate-pulse rounded-lg bg-accent/40" />
    </div>
  );
}
