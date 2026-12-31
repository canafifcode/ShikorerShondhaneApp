import { ViewTransition } from "react";

/**
 * Fades the old page out and lets the new one rise softly into place when moving between
 * pages (the CSS is in globals.css, under "Page transitions"). Used from template.tsx files,
 * which start over on every navigation; the header and footer stay put.
 * Browsers without view transitions simply switch pages as before.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
