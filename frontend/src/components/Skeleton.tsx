export function ResultSkeleton({ slow }: { slow?: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Analysing URL">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="grid gap-6 md:grid-cols-[1fr_260px]">
          <div className="space-y-3">
            <div className="skeleton h-8 w-56" />
            <div className="skeleton h-4 w-full max-w-md" />
            <div className="skeleton h-4 w-3/4 max-w-sm" />
            <div className="mt-4 flex gap-6"><div className="skeleton h-10 w-24" /><div className="skeleton h-10 w-24" /><div className="skeleton h-10 w-24" /></div>
          </div>
          <div className="skeleton h-32 w-full" />
        </div>
      </div>
      <div className="skeleton h-24 w-full" />
      {slow && <p className="text-center text-sm text-muted">The analysis server is starting up. Free hosting sleeps when idle; the first check can take up to a minute.</p>}
    </div>
  );
}
