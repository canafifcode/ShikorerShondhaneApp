/** Between admin pages, if the next one takes a moment: a quiet bar that waits a beat before showing. */
export default function Loading() {
  return (
    <div role="status" className="page-wait space-y-3 pt-2">
      <div className="h-7 w-48 animate-pulse rounded bg-slate-200" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200" />
      <div className="h-40 animate-pulse rounded-lg bg-slate-200/70" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
