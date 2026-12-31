import { PageTransition } from "@/components/page-transition";

// Starts over on every navigation at this level, so the page change can animate.
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
