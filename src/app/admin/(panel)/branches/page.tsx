import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { Card, EmptyState, Field, PageHeader, inputClass } from "@/components/admin/ui";
import type { Branch, Person } from "@/lib/types";
import { createBranch, deleteBranch, updateBranch } from "./actions";
import { personLabel } from "../people/person-fields";

export const metadata: Metadata = { title: "Branches" };

type Brief = Pick<Person, "id" | "full_name" | "nickname" | "birth_date" | "branch_id">;

export default async function BranchesAdminPage() {
  const supabase = await createClient();
  const [{ data: branches }, { data: people }] = await Promise.all([
    supabase.from("branches").select("*").order("name").returns<Branch[]>(),
    supabase
      .from("persons")
      .select("id, full_name, nickname, birth_date, branch_id")
      .order("full_name")
      .returns<Brief[]>(),
  ]);

  const memberCount = (branchId: string) => people?.filter((p) => p.branch_id === branchId).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branches"
        description="Group the tree into family lines, such as one per child of the eldest ancestors."
      />

      <Card title="New branch">
        <ActionForm action={createBranch} submitLabel="Add branch" resetOnSuccess>
          <BranchFields people={people ?? []} />
        </ActionForm>
      </Card>

      {!branches?.length ? (
        <EmptyState>No branches yet.</EmptyState>
      ) : (
        branches.map((b) => (
          <Card key={b.id}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">{b.name}</h2>
              <Link href={`/admin/people?branch=${b.id}`} className="text-sm text-slate-600 hover:underline">
                {memberCount(b.id)} people →
              </Link>
            </div>
            <ActionForm action={updateBranch.bind(null, b.id)} submitLabel="Save">
              <BranchFields branch={b} people={people ?? []} />
            </ActionForm>
            <form action={deleteBranch.bind(null, b.id)} className="mt-3 border-t border-slate-100 pt-3">
              <SubmitButton
                variant="danger"
                size="sm"
                confirm={`Delete the ${b.name} branch? People in it stay in the tree without a branch.`}
              >
                Delete branch
              </SubmitButton>
            </form>
          </Card>
        ))
      )}
    </div>
  );
}

function BranchFields({ branch, people }: { branch?: Branch; people: Brief[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Name">
        <input name="name" required defaultValue={branch?.name} className={inputClass} />
      </Field>
      <Field label="Name in Bangla" hint="Optional">
        <input name="name_bn" defaultValue={branch?.name_bn ?? ""} className={inputClass} />
      </Field>
      <Field label="Head of branch" hint="The ancestor this branch starts from">
        <select name="root_person_id" defaultValue={branch?.root_person_id ?? ""} className={inputClass}>
          <option value="">Not set</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {personLabel(p)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Description" hint="Optional">
        <input name="description" defaultValue={branch?.description ?? ""} className={inputClass} />
      </Field>
    </div>
  );
}
