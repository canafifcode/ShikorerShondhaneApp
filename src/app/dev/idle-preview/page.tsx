import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { IdleTimeout } from "@/components/idle-timeout";

export const metadata: Metadata = {
  title: "Idle timeout preview (dev)",
  robots: { index: false },
};

// The idle-timeout warning and sign-out, without needing to be signed in. Development only.
// To see it, set localStorage "ss:last-activity" to a time just under 30 minutes ago.
export default function IdlePreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="p-8 text-sm text-stone-700">
      <p>The member idle timeout is running on this page.</p>
      <IdleTimeout area="member" />
    </div>
  );
}
