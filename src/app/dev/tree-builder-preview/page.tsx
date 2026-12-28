import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { TreeBuilder } from "@/components/admin/tree-builder";
import { demoLinks, demoPeople } from "@/lib/tree/demo-fixture";
import type { PlaceState } from "@/app/admin/(panel)/people/actions";

export const metadata: Metadata = {
  title: "Tree builder preview (dev)",
  robots: { index: false },
};

// The admin's tree builder on the demo family, with no database or login. Development only:
// dragging, the drop previews and the form all work, but nothing is saved.
export default function TreeBuilderPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  async function saveNothing(_: PlaceState, form: FormData): Promise<PlaceState> {
    "use server";
    const relation = String(form.get("relation") ?? "");
    const sent = ["relation", "full_name", "gender", "other_parent", "spouse_of"].map((k) => `${k}=${String(form.get(k) ?? "")}`);
    return { error: `Preview only, nothing was saved. Sent ${sent.join(", ")} (relation was ${relation}).` };
  }

  return (
    <div className="flex h-screen flex-col">
      <p className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
        Development preview of the tree builder on the demo family. The real one is at /admin/tree.
      </p>
      <div className="flex-1">
        <TreeBuilder people={demoPeople} links={demoLinks} action={saveNothing} />
      </div>
    </div>
  );
}
