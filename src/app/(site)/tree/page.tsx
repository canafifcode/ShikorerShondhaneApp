import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ApprovalNotice } from "@/components/approval-notice";

export const metadata: Metadata = { title: "Family tree" };

export default function TreePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Family tree</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-stone-100" />}>
        <TreeContent />
      </Suspense>
    </div>
  );
}

async function TreeContent() {
  const { profile } = await requireUser("/tree");

  if (profile.status !== "approved") {
    return <ApprovalNotice status={profile.status} />;
  }
  return <p className="text-stone-600">The interactive tree viewer is the next step to build.</p>;
}
