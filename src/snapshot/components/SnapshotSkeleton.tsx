export function SnapshotSkeleton() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-4 px-1 py-2"
      aria-busy="true"
      aria-label="Loading Snapshot research"
    >
      <div className="axiom-card rounded-3xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="h-4 w-32 animate-pulse rounded-full bg-[var(--bg-surface-2)]" />
            <div className="h-7 w-64 animate-pulse rounded-xl bg-[var(--bg-surface-2)]" />
            <div className="h-4 w-44 animate-pulse rounded-full bg-[var(--bg-surface-2)]" />
          </div>
          <div className="space-y-2 text-right">
            <div className="ml-auto h-8 w-36 animate-pulse rounded-xl bg-[var(--bg-surface-2)]" />
            <div className="ml-auto h-5 w-24 animate-pulse rounded-full bg-[var(--bg-surface-2)]" />
          </div>
        </div>
        <div className="mt-5 h-56 w-full animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
        <div className="space-y-4">
          <div className="axiom-card h-36 animate-pulse rounded-3xl p-5" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="axiom-card h-32 animate-pulse rounded-3xl p-4" />
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="axiom-card h-64 animate-pulse rounded-3xl p-5" />
          <div className="axiom-card h-44 animate-pulse rounded-3xl p-5" />
        </div>
      </div>
    </div>
  );
}
