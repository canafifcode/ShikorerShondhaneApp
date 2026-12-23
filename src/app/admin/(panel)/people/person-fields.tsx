import { Field, inputClass } from "@/components/admin/ui";
import type { Branch, Person } from "@/lib/types";

/** Inputs shared by the "add person" and "edit person" forms. */
export function PersonFields({ person, branches }: { person?: Person; branches: Pick<Branch, "id" | "name">[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name">
        <input name="full_name" required defaultValue={person?.full_name} className={inputClass} />
      </Field>
      <Field label="Name in Bangla" hint="Optional">
        <input name="full_name_bn" defaultValue={person?.full_name_bn ?? ""} className={inputClass} />
      </Field>
      <Field label="Nickname" hint="Optional">
        <input name="nickname" defaultValue={person?.nickname ?? ""} className={inputClass} />
      </Field>
      <Field label="Gender">
        <select name="gender" defaultValue={person?.gender ?? ""} className={inputClass}>
          <option value="">Not set</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <Field label="Date of birth" hint="Optional">
        <input name="birth_date" type="date" defaultValue={person?.birth_date ?? ""} className={inputClass} />
      </Field>
      <Field label="Date of death" hint="Leave empty if living or unknown">
        <input name="death_date" type="date" defaultValue={person?.death_date ?? ""} className={inputClass} />
      </Field>
      <Field label="Branch">
        <select name="branch_id" defaultValue={person?.branch_id ?? ""} className={inputClass}>
          <option value="">No branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
        <input type="checkbox" name="is_deceased" defaultChecked={person?.is_deceased} className="h-4 w-4" />
        Deceased (date unknown)
      </label>
      <div className="sm:col-span-2">
        <Field label="About" hint="Optional: occupation, where they lived, anything the family should remember">
          <textarea name="bio" rows={3} defaultValue={person?.bio ?? ""} className={inputClass} />
        </Field>
      </div>
    </div>
  );
}

/** "Rahim Uddin (b. 1950)" — helps tell apart people with the same name. */
export function personLabel(p: Pick<Person, "full_name" | "birth_date" | "nickname">) {
  const year = p.birth_date?.slice(0, 4);
  return `${p.full_name}${p.nickname ? ` "${p.nickname}"` : ""}${year ? ` (b. ${year})` : ""}`;
}
