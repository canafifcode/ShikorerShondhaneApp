import { Logo } from "@/components/logo";

/**
 * Between pages, if the next one takes a moment: the logo breathing gently.
 * It waits a beat before appearing, so quick page changes don't flash it.
 */
export default function Loading() {
  return (
    <div role="status" className="page-wait flex min-h-[50vh] flex-col items-center justify-center gap-4">
      <Logo size={88} className="page-wait-logo" />
      <div className="kantha w-24 opacity-70" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
