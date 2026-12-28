import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { PageHeader } from "@/components/admin/ui";
import { TreeBuilder } from "@/components/admin/tree-builder";
import type { TreeLink, TreePerson } from "@/lib/tree/family";

export const metadata: Metadata = { title: "Tree builder" };

const COLUMNS = "id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, branch_id, photo_path";

export default async function TreeBuilderPage() {
  const supabase = await createClient();
  const [{ data: rows, error }, { data: links }] = await Promise.all([
    supabase.from("persons").select(COLUMNS).returns<(TreePerson & { photo_path: string | null })[]>(),
    supabase.from("relationships").select("person_a, person_b, type").returns<TreeLink[]>(),
  ]);
  if (error) throw new Error(error.message);

  const urls = await signedUrls(supabase, (rows ?? []).map((r) => r.photo_path));
  const people: TreePerson[] = (rows ?? []).map(({ photo_path, ...p }) => ({
    ...p,
    photo_url: photo_path ? (urls.get(photo_path) ?? null) : null,
  }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tree builder"
        description="Drag a new person onto the tree: above someone to add a parent, below to add a child, beside to add a husband, wife, brother or sister. On a phone, tap a person instead."
      />
      <div className="h-[75vh] min-h-[480px] overflow-hidden rounded-lg border border-slate-200 bg-white">
        <TreeBuilder people={people} links={links ?? []} />
      </div>
    </div>
  );
}
