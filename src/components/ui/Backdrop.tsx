/** Fixed scenery behind app pages: two soft glows over a grid floor receding to the horizon. */
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden">
      <div className="absolute inset-0 bg-[radial-gradient(55%_45%_at_85%_0%,var(--glow-1),transparent_70%),radial-gradient(45%_40%_at_10%_20%,var(--glow-2),transparent_70%)]" />
      <div className="grid-floor" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(to_top,var(--canvas),transparent)] opacity-60" />
    </div>
  );
}
