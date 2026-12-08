/**
 * Dimension-matched loading skeletons that eliminate layout shift (CLS)
 * while the initial market directory, hero arena, or chart detail fetches.
 */

export function MarketDirectorySkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Loading active polls">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-lg border border-line bg-surface p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-3 w-16 rounded bg-track" />
            <div className="h-3 w-14 rounded bg-track" />
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-4 w-full rounded bg-track" />
            <div className="h-4 w-3/4 rounded bg-track" />
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-track" />
          <div className="mt-2 flex items-center justify-between">
            <div className="h-3 w-24 rounded bg-track" />
            <div className="h-3 w-16 rounded bg-track" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HeroArenaSkeleton() {
  return (
    <div
      className="animate-pulse overflow-hidden rounded-lg border border-line bg-surface"
      role="status"
      aria-label="Loading live poll"
    >
      <div className="h-32 w-full border-b border-line bg-track sm:h-44" />
      <div className="space-y-3.5 p-3.5 sm:p-4">
        <div className="h-3.5 w-5/6 rounded bg-track" />
        {/* Live Voting Scoreboard skeleton */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-line bg-bg/70 p-3">
              <div className="h-2.5 w-20 rounded bg-track" />
              <div className="mt-2 h-6 w-24 rounded bg-track" />
              <div className="mt-1.5 h-2.5 w-16 rounded bg-track" />
            </div>
          ))}
        </div>
        {/* Tug-of-war + contender cards skeleton */}
        <div className="rounded-lg border border-line bg-bg/70 p-3">
          <div className="flex justify-between">
            <div className="h-3.5 w-24 rounded bg-track" />
            <div className="h-3.5 w-24 rounded bg-track" />
          </div>
          <div className="mt-2.5 h-4 w-full rounded-full bg-track" />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-line bg-bg/60 p-3">
              <div className="flex items-center gap-3">
                <div className="size-14 shrink-0 rounded-full bg-track" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-28 rounded bg-track" />
                  <div className="h-4 w-20 rounded bg-track" />
                  <div className="h-2.5 w-full rounded bg-track" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ConsensusChartSkeleton() {
  return (
    <div
      className="animate-pulse rounded-lg border border-line bg-surface p-4"
      role="status"
      aria-label="Loading live consensus chart"
    >
      {/* Top header & controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="space-y-1.5">
          <div className="h-4 w-48 rounded bg-track" />
          <div className="h-3 w-64 rounded bg-track" />
        </div>
        <div className="flex gap-1.5">
          <div className="h-7 w-24 rounded bg-track" />
          <div className="h-7 w-28 rounded bg-track" />
          <div className="h-7 w-16 rounded bg-track" />
        </div>
      </div>

      {/* KPI strip */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-md border border-line bg-bg/60 p-2.5">
            <div className="h-2.5 w-16 rounded bg-track" />
            <div className="mt-2 h-5 w-20 rounded bg-track" />
          </div>
        ))}
      </div>

      {/* Main SVG chart canvas placeholder (matches ConsensusChart height) */}
      <div className="mt-4 flex h-[230px] items-end gap-2 rounded-lg border border-line bg-bg/40 p-4 sm:h-[260px]">
        {[38, 52, 46, 61, 58, 72, 68, 79, 74, 83, 78, 86].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-track/80"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>

      {/* Bottom reaction / legend strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="flex gap-2">
          <div className="h-6 w-20 rounded bg-track" />
          <div className="h-6 w-20 rounded bg-track" />
          <div className="h-6 w-20 rounded bg-track" />
        </div>
        <div className="flex gap-1.5">
          <div className="h-7 w-14 rounded bg-track" />
          <div className="h-7 w-14 rounded bg-track" />
          <div className="h-7 w-14 rounded bg-track" />
        </div>
      </div>
    </div>
  );
}
