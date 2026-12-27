// Turns supabase/seed/demo-family.json into SQL for the Supabase SQL editor.
//   node scripts/generate-demo-seed.mjs
// Writes supabase/seed/demo_family.sql (load) and supabase/seed/remove_demo_family.sql (remove).
// Demo rows use fixed ids with recognisable prefixes, so loading again replaces them
// and removing them never touches real family data.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { demoIds, PERSON_PREFIX, BRANCH_PREFIX } from "./demo-ids.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const data = JSON.parse(readFileSync(`${root}supabase/seed/demo-family.json`, "utf8"));
const { personId, branchId } = demoIds(data);

const q = (v) => (v === undefined || v === null ? "null" : `'${String(v).replaceAll("'", "''")}'`);

const removeSql = `-- Removes the demo family (and nothing else).
begin;
update public.profiles set person_id = null where person_id::text like '${PERSON_PREFIX}%';
delete from public.persons  where id::text like '${PERSON_PREFIX}%';   -- relationships cascade
delete from public.branches where id::text like '${BRANCH_PREFIX}%';
commit;
`;

const branches = data.branches
  .map((b) => `  (${q(branchId(b.key))}, ${q(b.name)}, ${q(b.name_bn)})`)
  .join(",\n");

const persons = data.persons
  .map((p) =>
    [
      q(personId(p.key)),
      q(p.full_name),
      q(p.full_name_bn),
      q(p.nickname),
      q(p.gender),
      p.birth_date ? `${q(p.birth_date)}::date` : "null",
      p.death_date ? `${q(p.death_date)}::date` : "null",
      p.death_date ? "true" : "false",
      q(p.bio),
      p.branch ? `${q(branchId(p.branch))}::uuid` : "null",
    ].join(", "),
  )
  .map((row) => `  (${row})`)
  .join(",\n");

const parentRows = data.children.flatMap(({ parents, children }) =>
  parents.flatMap((parent) => children.map((child) => `  (${q(personId(parent))}::uuid, ${q(personId(child))}::uuid)`)),
);
const spouseRows = data.spouses.map(([a, b]) => `  (${q(personId(a))}::uuid, ${q(personId(b))}::uuid)`);

const roots = data.branches
  .map((b) => `update public.branches set root_person_id = ${q(personId(b.root))} where id = ${q(branchId(b.key))};`)
  .join("\n");

const seedSql = `-- Demo family: ${data.persons.length} people over five generations, ${data.branches.length} branches.
-- Generated from supabase/seed/demo-family.json by scripts/generate-demo-seed.mjs. Do not edit by hand.
-- Safe to run again: it replaces the previous demo data. Remove it with remove_demo_family.sql.

begin;

-- Clear any earlier copy of the demo.
update public.profiles set person_id = null where person_id::text like '${PERSON_PREFIX}%';
delete from public.persons  where id::text like '${PERSON_PREFIX}%';
delete from public.branches where id::text like '${BRANCH_PREFIX}%';

insert into public.branches (id, name, name_bn) values
${branches};

insert into public.persons
  (id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, branch_id)
values
${persons};

${roots}

insert into public.relationships (person_a, person_b, type)
select parent, child, 'parent_of'::public.relationship_type from (values
${parentRows.join(",\n")}
) as t(parent, child);

-- Spouses are stored once, smaller id first.
insert into public.relationships (person_a, person_b, type)
select least(a, b), greatest(a, b), 'spouse_of'::public.relationship_type from (values
${spouseRows.join(",\n")}
) as t(a, b);

commit;
`;

writeFileSync(`${root}supabase/seed/demo_family.sql`, seedSql);
writeFileSync(`${root}supabase/seed/remove_demo_family.sql`, removeSql);
console.log(
  `Wrote demo_family.sql: ${data.persons.length} people, ${parentRows.length} parent links, ${spouseRows.length} marriages, ${data.branches.length} branches.`,
);
