// Runs the real migrations and the demo seed in an in-process Postgres (PGlite),
// with small stand-ins for the parts Supabase provides (auth.users, auth.uid(), storage).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { demo, id } from "./demo-fixture";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const sql = (path: string) => readFileSync(`${root}${path}`, "utf8");

const MIGRATIONS = [
  "0001_init.sql",
  "0002_grants.sql",
  "0003_event_lifecycle.sql",
  "0004_super_admin.sql",
  "0005_join_requests.sql",
  "0006_passed_away_and_suggestions.sql",
  "0007_phone_and_privacy.sql",
  "0008_memories.sql",
  "0009_join_photo.sql",
  "0010_member_photo.sql",
  "0011_remove_member.sql",
  "0012_media_likes.sql",
].map((f) => sql(`supabase/migrations/${f}`));

const SUPABASE_STANDINS = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb not null default '{}'
  );
  -- The signed-in user for the current test, set with set_config('test.uid', ...).
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select, insert, delete on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

let db: PGlite;
const count = async (query: string) =>
  Number((await db.query<{ n: number }>(query)).rows[0].n);
const signInAs = (uid: string | null) =>
  db.query("select set_config('test.uid', $1, false)", [uid ?? ""]);

async function newUser(
  email: string,
  join?: Record<string, unknown>,
  phone?: string,
) {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [
      email,
      JSON.stringify({
        full_name: email.split("@")[0],
        ...(join && { join }),
        ...(phone && { phone }),
      }),
    ],
  );
  return rows[0].id;
}

/** Run `fn` as the website would: the authenticated role, so row-level security applies. */
async function asWebsite<T>(uid: string, fn: () => Promise<T>) {
  await signInAs(uid);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await signInAs(null);
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STANDINS);
  for (const m of MIGRATIONS) await db.exec(m);
});

describe("demo family seed", () => {
  beforeAll(async () => {
    await db.exec(sql("supabase/seed/demo_family.sql"));
  });

  it("loads everyone, every link and the branches", async () => {
    expect(await count("select count(*) as n from persons")).toBe(
      demo.data.persons.length,
    );
    expect(
      await count(
        "select count(*) as n from relationships where type = 'parent_of'",
      ),
    ).toBe(44);
    expect(
      await count(
        "select count(*) as n from relationships where type = 'spouse_of'",
      ),
    ).toBe(13);
    expect(
      await count(
        "select count(*) as n from branches where root_person_id is not null",
      ),
    ).toBe(3);
  });

  it("marks people with a death date as deceased", async () => {
    const { rows } = await db.query<{ is_deceased: boolean }>(
      "select is_deceased from persons where id = $1",
      [id("karim")],
    );
    expect(rows[0].is_deceased).toBe(true);
  });

  it("get_descendants and get_ancestors walk the whole tree", async () => {
    expect(
      await count(
        `select count(*) as n from get_descendants('${id("karim")}')`,
      ),
    ).toBe(22);
    expect(
      await count(
        `select max(depth) as n from get_descendants('${id("karim")}')`,
      ),
    ).toBe(4);
    expect(
      await count(`select count(*) as n from get_ancestors('${id("aaraf")}')`),
    ).toBe(12);
  });

  it("refuses a link that would make someone their own ancestor", async () => {
    await expect(
      db.query(
        "insert into relationships (person_a, person_b, type) values ($1, $2, 'parent_of')",
        [id("rayyan"), id("karim")],
      ),
    ).rejects.toThrow(/own ancestor/);
  });

  it("refuses the same link twice and spouses stored in the wrong order", async () => {
    await expect(
      db.query(
        "insert into relationships (person_a, person_b, type) values ($1, $2, 'parent_of')",
        [id("karim"), id("rokeya")],
      ),
    ).rejects.toThrow(/relationships_unique/);
    const [a, b] = [id("rokeya"), id("rafi")].sort();
    await expect(
      db.query(
        "insert into relationships (person_a, person_b, type) values ($1, $2, 'spouse_of')",
        [b, a],
      ),
    ).rejects.toThrow(/relationships_spouse_ord/);
  });

  it("can be loaded again without duplicating anything", async () => {
    await db.exec(sql("supabase/seed/demo_family.sql"));
    expect(await count("select count(*) as n from persons")).toBe(
      demo.data.persons.length,
    );
    expect(await count("select count(*) as n from relationships")).toBe(57);
  });

  it("removal deletes only demo data and unlinks accounts", async () => {
    const real = (
      await db.query<{ id: string }>(
        "insert into persons (full_name) values ('Real Person') returning id",
      )
    ).rows[0].id;
    const user = await newUser("cousin@example.com");
    await db.query("update profiles set person_id = $1 where id = $2", [
      id("afif"),
      user,
    ]);

    await db.exec(sql("supabase/seed/remove_demo_family.sql"));

    expect(await count("select count(*) as n from persons")).toBe(1);
    expect(
      await count(`select count(*) as n from persons where id = '${real}'`),
    ).toBe(1);
    expect(await count("select count(*) as n from relationships")).toBe(0);
    expect(await count("select count(*) as n from branches")).toBe(0);
    expect(
      await count(
        `select count(*) as n from profiles where id = '${user}' and person_id is null`,
      ),
    ).toBe(1);
  });
});

describe("account rules", () => {
  let superAdmin: string;
  let admin: string;
  let member: string;

  beforeAll(async () => {
    await signInAs(null); // like the SQL editor
    superAdmin = await newUser("super@example.com");
    admin = await newUser("admin@example.com");
    member = await newUser("member@example.com");
    await db.query(
      "update profiles set role = 'admin', status = 'approved', is_super_admin = true where id = $1",
      [superAdmin],
    );
    await db.query(
      "update profiles set role = 'admin', status = 'approved' where id = $1",
      [admin],
    );
    await db.query("update profiles set status = 'approved' where id = $1", [
      member,
    ]);
  });

  it("creates a profile with the sign-up name and email", async () => {
    const { rows } = await db.query<{
      full_name: string;
      email: string;
      status: string;
    }>("select full_name, email, status from profiles where id = $1", [member]);
    expect(rows[0]).toEqual({
      full_name: "member",
      email: "member@example.com",
      status: "approved",
    });
  });

  it("stops a member from making themselves an admin", async () => {
    await signInAs(member);
    await expect(
      db.query("update profiles set role = 'admin' where id = $1", [member]),
    ).rejects.toThrow(/Only admins/);
    await signInAs(null);
  });

  it("stops an ordinary admin from touching the super admin or managing admins", async () => {
    await signInAs(admin);
    await expect(
      db.query("update profiles set status = 'blocked' where id = $1", [
        superAdmin,
      ]),
    ).rejects.toThrow(/super admin/);
    await expect(
      db.query("update profiles set role = 'admin' where id = $1", [member]),
    ).rejects.toThrow(/Only the super admin/);
    await expect(
      db.query("update profiles set is_super_admin = true where id = $1", [
        admin,
      ]),
    ).rejects.toThrow(/only be changed in the database/);
    // Ordinary admin work is still allowed.
    await db.query("update profiles set status = 'blocked' where id = $1", [
      member,
    ]);
    await db.query("update profiles set status = 'approved' where id = $1", [
      member,
    ]);
    await signInAs(null);
  });

  it("lets the super admin manage admins but never demote themselves", async () => {
    await signInAs(superAdmin);
    await db.query("update profiles set role = 'admin' where id = $1", [
      member,
    ]);
    await db.query("update profiles set role = 'member' where id = $1", [
      member,
    ]);
    await expect(
      db.query("update profiles set role = 'member' where id = $1", [
        superAdmin,
      ]),
    ).rejects.toThrow(/profiles_super_admin_is_admin/);
    await signInAs(null);
  });

  it("allows only one super admin", async () => {
    await expect(
      db.query("update profiles set is_super_admin = true where id = $1", [
        admin,
      ]),
    ).rejects.toThrow(/profiles_one_super_admin/);
  });
});

describe("joining the family", () => {
  let admin: string;
  let grandpa: string;
  let grandma: string;
  let dad: string;

  const person = async (full_name: string, gender: string) =>
    (
      await db.query<{ id: string }>(
        "insert into persons (full_name, gender) values ($1, $2) returning id",
        [full_name, gender],
      )
    ).rows[0].id;
  const links = async (a: string, b: string, type: string) =>
    count(
      `select count(*) as n from relationships where person_a = '${a}' and person_b = '${b}' and type = '${type}'`,
    );

  const JOIN = {
    full_name: "Nadia Karim",
    full_name_bn: "নাদিয়া করিম",
    gender: "female",
    birth_date: "1994-05-02",
    bio: "  Teacher in Sylhet.  ",
    father_name: "Kamal Karim",
    mother_name: "Shirin Akter",
    spouse_names: ["Tanvir Hasan", "  "],
    children: [
      { name: "Ayan", gender: "male" },
      { name: "" },
      { name: "Mim", gender: "girl" },
    ],
  };

  beforeAll(async () => {
    await signInAs(null);
    admin = await newUser("joinadmin@example.com");
    await db.query(
      "update profiles set role = 'admin', status = 'approved' where id = $1",
      [admin],
    );
    grandpa = await person("Rahim Karim", "male");
    grandma = await person("Jahanara Karim", "female");
    dad = await person("Kamal Karim", "male");
    await db.query(
      "insert into relationships (person_a, person_b, type) values ($1, $3, 'parent_of'), ($2, $3, 'parent_of')",
      [grandpa, grandma, dad],
    );
  });

  it("saves what was given at sign-up as a request, tidied up", async () => {
    const user = await newUser("nadia@example.com", JOIN);
    const { rows } = await db.query<Record<string, unknown>>(
      "select * from join_requests where profile_id = $1",
      [user],
    );
    expect(rows[0]).toMatchObject({
      full_name: "Nadia Karim",
      gender: "female",
      bio: "Teacher in Sylhet.",
      father_name: "Kamal Karim",
      spouse_names: ["Tanvir Hasan"],
      children: [
        { name: "Ayan", gender: "male" },
        { name: "Mim", gender: null },
      ],
    });
    expect(
      await count(
        `select count(*) as n from profiles where id = '${user}' and status = 'pending'`,
      ),
    ).toBe(1);
  });

  it("still creates the account if the request is malformed", async () => {
    const user = await newUser("odd@example.com", {
      ...JOIN,
      birth_date: "not a date",
    });
    expect(
      await count(`select count(*) as n from profiles where id = '${user}'`),
    ).toBe(1);
    expect(
      await count(
        `select count(*) as n from join_requests where profile_id = '${user}'`,
      ),
    ).toBe(0);
  });

  it("lets a waiting member search the tree by name, with parents to tell people apart", async () => {
    const user = await newUser("searcher@example.com", JOIN);
    const found = await asWebsite(user, () =>
      db.query<{ full_name: string; parents: string | null; taken: boolean }>(
        "select * from join_find_people('kamal')",
      ),
    );
    expect(found.rows).toEqual([
      expect.objectContaining({
        full_name: "Kamal Karim",
        parents: "Rahim Karim & Jahanara Karim",
        taken: false,
      }),
    ]);

    const short = await asWebsite(user, () =>
      db.query("select * from join_find_people('ka')"),
    );
    expect(short.rows).toHaveLength(0);
    const wild = await asWebsite(user, () =>
      db.query("select * from join_find_people('%%%')"),
    );
    expect(wild.rows).toHaveLength(0);
    const byId = await asWebsite(user, () =>
      db.query("select * from join_find_people(ids => $1)", [[dad]]),
    );
    expect(byId.rows).toHaveLength(1);
  });

  it("gives nothing to visitors who aren't signed in, or to blocked accounts", async () => {
    await signInAs(null);
    expect(
      (await db.query("select * from join_find_people('kamal')")).rows,
    ).toHaveLength(0);
    const blocked = await newUser("blocked@example.com");
    await db.query("update profiles set status = 'blocked' where id = $1", [
      blocked,
    ]);
    expect(
      (
        await asWebsite(blocked, () =>
          db.query("select * from join_find_people('kamal')"),
        )
      ).rows,
    ).toHaveLength(0);
  });

  it("lets a member correct only their own request, and only while they wait", async () => {
    const user = await newUser("own@example.com", JOIN);
    const other = await newUser("other@example.com", JOIN);
    await asWebsite(user, () =>
      db.query("update join_requests set father_person_id = $1", [dad]),
    );
    expect(
      await count(
        `select count(*) as n from join_requests where father_person_id = '${dad}'`,
      ),
    ).toBe(1);
    expect(
      await count(
        `select count(*) as n from join_requests where profile_id = '${other}' and father_person_id is null`,
      ),
    ).toBe(1);
    const seen = await asWebsite(user, () =>
      db.query("select profile_id from join_requests"),
    );
    expect(seen.rows).toEqual([{ profile_id: user }]);

    await db.query("update profiles set status = 'blocked' where id = $1", [
      user,
    ]);
    await asWebsite(user, () =>
      db.query("update join_requests set father_person_id = null"),
    );
    expect(
      await count(
        `select count(*) as n from join_requests where father_person_id = '${dad}'`,
      ),
    ).toBe(1);
  });

  it("refuses approval from anyone but an admin", async () => {
    const user = await newUser("eager@example.com", JOIN);
    await expect(
      asWebsite(user, () =>
        db.query("select approve_join_request($1, '{}')", [user]),
      ),
    ).rejects.toThrow(/Only admins/);
  });

  it("approves a member into the tree with the relatives they named", async () => {
    const user = await newUser("approved@example.com", JOIN);
    const plan = {
      self: "new",
      father: dad,
      mother: "new",
      spouses: ["new"],
      children: [{ person: "new", other_parent: 0 }, { person: "skip" }],
    };
    const me = (
      await asWebsite(admin, () =>
        db.query<{ id: string }>("select approve_join_request($1, $2) as id", [
          user,
          JSON.stringify(plan),
        ]),
      )
    ).rows[0].id;

    const { rows } = await db.query<{
      full_name: string;
      birth_date: string;
      bio: string;
    }>(
      "select full_name, to_char(birth_date, 'YYYY-MM-DD') as birth_date, bio from persons where id = $1",
      [me],
    );
    expect(rows[0]).toEqual({
      full_name: "Nadia Karim",
      birth_date: "1994-05-02",
      bio: "Teacher in Sylhet.",
    });
    expect(await links(dad, me, "parent_of")).toBe(1);

    const mother = (
      await db.query<{ id: string }>(
        "select id from persons where full_name = 'Shirin Akter'",
      )
    ).rows[0].id;
    expect(await links(mother, me, "parent_of")).toBe(1);
    const [a, b] = [dad, mother].sort();
    expect(await links(a, b, "spouse_of")).toBe(1);

    const husband = (
      await db.query<{ id: string; gender: string }>(
        "select id, gender from persons where full_name = 'Tanvir Hasan'",
      )
    ).rows[0];
    expect(husband.gender).toBe("male");
    const ayan = (
      await db.query<{ id: string }>(
        "select id from persons where full_name = 'Ayan'",
      )
    ).rows[0].id;
    expect(await links(me, ayan, "parent_of")).toBe(1);
    expect(await links(husband.id, ayan, "parent_of")).toBe(1);
    expect(
      await count("select count(*) as n from persons where full_name = 'Mim'"),
    ).toBe(0);

    expect(
      await count(
        `select count(*) as n from profiles where id = '${user}' and status = 'approved' and person_id = '${me}'`,
      ),
    ).toBe(1);
    expect(
      await count(
        `select count(*) as n from join_requests where profile_id = '${user}'`,
      ),
    ).toBe(0);
  });

  it("fills only the blanks when the member is already in the tree", async () => {
    const user = await newUser("existing@example.com", JOIN);
    const already = await person("Nadia K.", "female");
    await db.query(
      "update persons set bio = 'Written by an admin' where id = $1",
      [already],
    );
    const plan = {
      self: already,
      father: "skip",
      mother: "skip",
      spouses: ["skip"],
      children: [{ person: "skip" }, { person: "skip" }],
    };
    await asWebsite(admin, () =>
      db.query("select approve_join_request($1, $2)", [
        user,
        JSON.stringify(plan),
      ]),
    );
    const { rows } = await db.query<{
      full_name: string;
      bio: string;
      birth: string;
    }>(
      "select full_name, bio, to_char(birth_date, 'YYYY') as birth from persons where id = $1",
      [already],
    );
    expect(rows[0]).toEqual({
      full_name: "Nadia K.",
      bio: "Written by an admin",
      birth: "1994",
    });
  });

  it("still adds a member to the tree after they were approved without it", async () => {
    const user = await newUser("approved-first@example.com", JOIN);
    // An admin pressed plain "Approve" on the Members page first.
    await asWebsite(admin, () =>
      db.query("update profiles set status = 'approved' where id = $1", [user]),
    );
    const plan = {
      self: "new",
      father: "skip",
      mother: "skip",
      spouses: ["skip"],
      children: [{ person: "skip" }, { person: "skip" }],
    };
    const me = (
      await asWebsite(admin, () =>
        db.query<{ id: string }>("select approve_join_request($1, $2) as id", [
          user,
          JSON.stringify(plan),
        ]),
      )
    ).rows[0].id;
    const { rows } = await db.query<{ status: string; person_id: string }>(
      "select status, person_id from profiles where id = $1",
      [user],
    );
    expect(rows[0]).toEqual({ status: "approved", person_id: me });
    expect(
      await count("select count(*) as n from join_requests where profile_id = '" + user + "'"),
    ).toBe(0);
  });

  it("changes nothing if any step fails", async () => {
    const user = await newUser("rollback@example.com", JOIN);
    const before = await count("select count(*) as n from persons");
    const plan = {
      self: "new",
      father: "new",
      mother: "new",
      spouses: ["new"],
      children: [{ person: "00000000-0000-4000-8000-000000000000" }],
    };
    await expect(
      asWebsite(admin, () =>
        db.query("select approve_join_request($1, $2)", [
          user,
          JSON.stringify(plan),
        ]),
      ),
    ).rejects.toThrow(/no longer in the family tree/);
    expect(await count("select count(*) as n from persons")).toBe(before);
    expect(
      await count(
        `select count(*) as n from profiles where id = '${user}' and status = 'pending'`,
      ),
    ).toBe(1);
  });
});

describe("family who have passed away", () => {
  let admin: string;
  let member: string;
  let pending: string;
  let grandpa: string;
  let grandma: string;
  let uncle: string;

  const person = async (full_name: string, gender: string) =>
    (
      await db.query<{ id: string }>(
        "insert into persons (full_name, gender) values ($1, $2) returning id",
        [full_name, gender],
      )
    ).rows[0].id;
  const row = async (personId: string) =>
    (
      await db.query<{
        full_name: string;
        is_deceased: boolean;
        death: string | null;
        bio: string | null;
        gender: string | null;
        photo_path: string | null;
      }>(
        "select full_name, is_deceased, to_char(death_date, 'YYYY-MM-DD') as death, bio, gender, photo_path from persons where id = $1",
        [personId],
      )
    ).rows[0];
  const links = (a: string, b: string, type: string) =>
    count(
      `select count(*) as n from relationships where person_a = '${a}' and person_b = '${b}' and type = '${type}'`,
    );
  const suggest = (uid: string, values: Record<string, unknown>) =>
    asWebsite(uid, () =>
      db.query<{ id: string }>(
        "insert into suggestions (author_id, person_id, kind, changes, photo_path, note) values ($1, $2, $3, $4, $5, $6) returning id",
        [
          uid,
          values.person_id,
          values.kind,
          JSON.stringify(values.changes ?? {}),
          values.photo_path ?? null,
          values.note ?? null,
        ],
      ),
    ).then((r) => r.rows[0].id);
  const apply = (
    sid: string,
    changes: Record<string, unknown>,
    photo: string | null = null,
  ) =>
    asWebsite(admin, () =>
      db.query<{ id: string }>("select apply_suggestion($1, $2, $3) as id", [
        sid,
        JSON.stringify(changes),
        photo,
      ]),
    ).then((r) => r.rows[0].id);

  beforeAll(async () => {
    await signInAs(null);
    admin = await newUser("passedadmin@example.com");
    member = await newUser("passedmember@example.com");
    pending = await newUser("passedpending@example.com");
    await db.query(
      "update profiles set role = 'admin', status = 'approved' where id = $1",
      [admin],
    );
    await db.query("update profiles set status = 'approved' where id = $1", [
      member,
    ]);
    grandpa = await person("Old Grandpa", "male");
    grandma = await person("Old Grandma", "female");
    uncle = await person("Uncle Rob", "male");
    await db.query(
      "insert into relationships (person_a, person_b, type) values ($1, $3, 'parent_of'), ($2, $3, 'parent_of')",
      [grandpa, grandma, uncle],
    );
  });

  describe("at sign-up", () => {
    const JOIN = {
      full_name: "Rina Das",
      gender: "female",
      birth_date: "1990-01-01",
      bio: "Hello, family.",
      father_name: "Late Father",
      mother_name: "Living Mother",
      spouse_names: ["Late Husband"],
      children: [{ name: "Late Baby", gender: "male" }],
      passed_away: {
        father: "1999-12-31",
        spouse_0: null,
        child_0: "",
        hacker: "x",
        mother_x: null,
      },
    };

    it("keeps only known relatives, with their dates", async () => {
      const user = await newUser("rina@example.com", JOIN);
      const { rows } = await db.query<{ passed_away: unknown }>(
        "select passed_away from join_requests where profile_id = $1",
        [user],
      );
      expect(rows[0].passed_away).toEqual({
        father: "1999-12-31",
        spouse_0: null,
        child_0: null,
      });
    });

    it("drops the request if a date of death isn't a date", async () => {
      const user = await newUser("rina2@example.com", {
        ...JOIN,
        passed_away: { father: "soon" },
      });
      expect(
        await count(
          `select count(*) as n from join_requests where profile_id = '${user}'`,
        ),
      ).toBe(0);
    });

    it("records them as passed away on approval, filling only blank dates", async () => {
      const user = await newUser("rina3@example.com", JOIN);
      const known = await person("Late Father", "male");
      await db.query(
        "update persons set is_deceased = true, death_date = '1998-01-01' where id = $1",
        [known],
      );
      const plan = {
        self: "new",
        father: known,
        mother: "new",
        spouses: ["new"],
        children: [{ person: "new", other_parent: 0 }],
      };
      const me = (
        await asWebsite(admin, () =>
          db.query<{ id: string }>(
            "select approve_join_request($1, $2) as id",
            [user, JSON.stringify(plan)],
          ),
        )
      ).rows[0].id;

      expect(await row(known)).toMatchObject({
        is_deceased: true,
        death: "1998-01-01",
      });
      const husband = (
        await db.query<{ id: string }>(
          "select person_a as id from relationships where type = 'spouse_of' and (person_a = $1 or person_b = $1)",
          [me],
        )
      ).rows[0];
      expect(husband).toBeDefined();
      expect(
        (
          await db.query<{ is_deceased: boolean }>(
            "select is_deceased from persons where full_name = 'Late Husband'",
          )
        ).rows[0].is_deceased,
      ).toBe(true);
      expect(
        (
          await db.query<{ is_deceased: boolean; death_date: string | null }>(
            "select is_deceased, death_date from persons where full_name = 'Late Baby'",
          )
        ).rows[0],
      ).toEqual({ is_deceased: true, death_date: null });
      expect(
        (
          await db.query<{ is_deceased: boolean }>(
            "select is_deceased from persons where full_name = 'Living Mother'",
          )
        ).rows[0].is_deceased,
      ).toBe(false);
    });
  });

  describe("suggestions", () => {
    it("can only be sent by approved members, as themselves, still pending", async () => {
      await expect(
        suggest(pending, {
          person_id: uncle,
          kind: "edit",
          changes: { bio: "x" },
        }),
      ).rejects.toThrow(/row-level security/);
      await expect(
        asWebsite(member, () =>
          db.query(
            "insert into suggestions (author_id, person_id, kind, status) values ($1, $2, 'edit', 'approved')",
            [member, uncle],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
      await expect(
        suggest(member, {
          person_id: uncle,
          kind: "edit",
          photo_path: `${admin}/suggestions/x.jpg`,
        }),
      ).rejects.toThrow(/row-level security/);
      expect(
        await suggest(member, {
          person_id: uncle,
          kind: "edit",
          photo_path: `${member}/suggestions/x.jpg`,
        }),
      ).toBeTruthy();
    });

    it("are seen only by their author and the admins", async () => {
      const other = await newUser("nosy@example.com");
      await db.query("update profiles set status = 'approved' where id = $1", [
        other,
      ]);
      await suggest(member, {
        person_id: uncle,
        kind: "edit",
        changes: { nickname: "Robby" },
      });
      const mine = await asWebsite(member, () =>
        db.query("select * from suggestions"),
      );
      const theirs = await asWebsite(other, () =>
        db.query("select * from suggestions"),
      );
      expect(mine.rows.length).toBeGreaterThan(0);
      expect(theirs.rows).toHaveLength(0);
      await expect(
        asWebsite(member, () =>
          db.query(
            "select apply_suggestion(id, '{}') from suggestions limit 1",
          ),
        ),
      ).rejects.toThrow(/Only admins/);
    });

    it("records a death and its story, as the admin adjusted it", async () => {
      const sid = await suggest(member, {
        person_id: grandpa,
        kind: "edit",
        changes: { death_date: "1990-04-04", bio: "A farmer from Comilla." },
        note: "From his grave stone",
      });
      await apply(
        sid,
        { death_date: "1990-04-05", bio: "A farmer from Comilla." },
        "admin/people/grandpa.jpg",
      );
      expect(await row(grandpa)).toMatchObject({
        is_deceased: true,
        death: "1990-04-05",
        bio: "A farmer from Comilla.",
        photo_path: "admin/people/grandpa.jpg",
      });
      const { rows } = await db.query<{ status: string; reviewed_by: string }>(
        "select status, reviewed_by from suggestions where id = $1",
        [sid],
      );
      expect(rows[0]).toEqual({ status: "approved", reviewed_by: admin });
      await expect(apply(sid, {})).rejects.toThrow(/already been reviewed/);
    });

    it("marks someone passed away with no known date", async () => {
      const sid = await suggest(member, {
        person_id: grandma,
        kind: "edit",
        changes: { is_deceased: true },
      });
      await apply(sid, { is_deceased: true });
      expect(await row(grandma)).toMatchObject({
        is_deceased: true,
        death: null,
      });
    });

    it("adds a missing father, married to the mother already there", async () => {
      const kid = await person("Little One", "female");
      const mum = await person("Mum", "female");
      await db.query(
        "insert into relationships (person_a, person_b, type) values ($1, $2, 'parent_of')",
        [mum, kid],
      );
      const sid = await suggest(member, {
        person_id: kid,
        kind: "add_relative",
        changes: {
          relation: "father",
          full_name: "Dad",
          death_date: "2001-01-01",
          other_parent_id: mum,
        },
      });
      const dad = await apply(sid, {
        relation: "father",
        full_name: "Dad",
        death_date: "2001-01-01",
        other_parent_id: mum,
      });
      expect(await row(dad)).toMatchObject({
        full_name: "Dad",
        gender: "male",
        is_deceased: true,
        death: "2001-01-01",
      });
      expect(await links(dad, kid, "parent_of")).toBe(1);
      const [a, b] = [dad, mum].sort();
      expect(await links(a, b, "spouse_of")).toBe(1);
    });

    it("adds a brother or sister as a child of the parents", async () => {
      const sid = await suggest(member, {
        person_id: uncle,
        kind: "add_relative",
        changes: {},
      });
      const aunt = await apply(sid, {
        relation: "sibling",
        full_name: "Aunt May",
        gender: "female",
        is_deceased: true,
      });
      expect(await links(grandpa, aunt, "parent_of")).toBe(1);
      expect(await links(grandma, aunt, "parent_of")).toBe(1);
      expect(await row(aunt)).toMatchObject({ is_deceased: true, death: null });
    });

    it("refuses a sibling for someone with no parents in the tree, changing nothing", async () => {
      const before = await count("select count(*) as n from persons");
      const sid = await suggest(member, {
        person_id: grandpa,
        kind: "add_relative",
        changes: {},
      });
      await expect(
        apply(sid, { relation: "sibling", full_name: "Great Uncle" }),
      ).rejects.toThrow(/parents to the tree first/);
      expect(await count("select count(*) as n from persons")).toBe(before);
      expect(
        await count(
          `select count(*) as n from suggestions where id = '${sid}' and status = 'pending'`,
        ),
      ).toBe(1);
    });

    it("adds a child with their other parent", async () => {
      const wife = await person("Wife Of Rob", "female");
      const [a, b] = [uncle, wife].sort();
      await db.query(
        "insert into relationships (person_a, person_b, type) values ($1, $2, 'spouse_of')",
        [a, b],
      );
      const sid = await suggest(member, {
        person_id: uncle,
        kind: "add_relative",
        changes: {},
      });
      const baby = await apply(sid, {
        relation: "child",
        full_name: "Baby Rob",
        gender: "male",
        other_parent_id: wife,
      });
      expect(await links(uncle, baby, "parent_of")).toBe(1);
      expect(await links(wife, baby, "parent_of")).toBe(1);
    });
  });
});

describe("phone numbers and account privacy", () => {
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    await signInAs(null);
    alice = await newUser("alice@example.com", undefined, "+8801712345678");
    bob = await newUser("bob@example.com", undefined, "call me maybe");
    await db.query(
      "update profiles set status = 'approved' where id = any($1)",
      [[alice, bob]],
    );
  });

  it("keeps the phone number given at sign-up, and leaves out a malformed one", async () => {
    const { rows } = await db.query<{ id: string; phone: string | null }>(
      "select id, phone from profiles where id = any($1)",
      [[alice, bob]],
    );
    expect(Object.fromEntries(rows.map((r) => [r.id, r.phone]))).toEqual({
      [alice]: "+8801712345678",
      [bob]: null,
    });
  });

  it("lets members change their own phone number, in the right format only", async () => {
    await asWebsite(bob, () =>
      db.query("update profiles set phone = '+447911123456' where id = $1", [
        bob,
      ]),
    );
    expect(
      await count(
        `select count(*) as n from profiles where id = '${bob}' and phone = '+447911123456'`,
      ),
    ).toBe(1);
    await expect(
      asWebsite(bob, () =>
        db.query("update profiles set phone = '12345' where id = $1", [bob]),
      ),
    ).rejects.toThrow(/profiles_phone_format/);
  });

  it("hides one member's phone number and account from another", async () => {
    const seen = await asWebsite(bob, () =>
      db.query<{ id: string }>("select id from profiles"),
    );
    expect(seen.rows).toEqual([{ id: bob }]);
    await asWebsite(bob, () =>
      db.query("update profiles set phone = '+8801999999999' where id = $1", [
        alice,
      ]),
    );
    expect(
      await count(
        `select count(*) as n from profiles where id = '${alice}' and phone = '+8801712345678'`,
      ),
    ).toBe(1);
  });

  it("stops members changing the email the admins see", async () => {
    await expect(
      asWebsite(bob, () =>
        db.query(
          "update profiles set email = 'boss@example.com' where id = $1",
          [bob],
        ),
      ),
    ).rejects.toThrow(/email can't be changed/);
  });
});

describe("picnic memories", () => {
  let admin: string;
  let rina: string;
  let tanvir: string;
  let waiting: string;
  let open: string;
  let upcoming: string;
  let closed: string;

  const newEvent = async (slug: string, status: string, uploadsOpen = true) =>
    (
      await db.query<{ id: string }>(
        "insert into events (slug, title, year, status, uploads_open) values ($1, $1, 2025, $2, $3) returning id",
        [slug, status, uploadsOpen],
      )
    ).rows[0].id;

  const addMedia = (uid: string, event: string, path: string, extra = "") =>
    asWebsite(uid, () =>
      db.query(
        `insert into media (event_id, uploader_id, type, storage_path${extra ? ", caption" : ""}) values ($1, $2, 'image', $3${extra ? ", $4" : ""})`,
        [event, uid, path, ...(extra ? [extra] : [])],
      ),
    );
  const putFile = (uid: string, name: string) =>
    asWebsite(uid, () =>
      db.query(
        "insert into storage.objects (bucket_id, name) values ('media', $1)",
        [name],
      ),
    );
  const memories = (uid: string, event: string) =>
    asWebsite(uid, () =>
      db.query<{
        storage_path: string;
        shared_by: string | null;
        total: number;
      }>("select * from event_memories($1)", [event]),
    );

  beforeAll(async () => {
    await signInAs(null);
    admin = await newUser("memories-admin@example.com");
    rina = await newUser("rina@example.com");
    tanvir = await newUser("tanvir@example.com");
    waiting = await newUser("waiting@example.com");
    await db.query(
      "update profiles set role = 'admin', status = 'approved' where id = $1",
      [admin],
    );
    await db.query(
      "update profiles set status = 'approved' where id = any($1)",
      [[rina, tanvir]],
    );
    open = await newEvent("picnic-2025", "ongoing");
    upcoming = await newEvent("picnic-2026", "upcoming");
    closed = await newEvent("picnic-2024", "ended", false);
  });

  it("lets a member share to their own folder while the event takes uploads, as pending", async () => {
    await putFile(rina, `${rina}/${open}/a.jpg`);
    await addMedia(rina, open, `${rina}/${open}/a.jpg`, "Tug of war");
    await putFile(rina, `${rina}/suggestions/face.jpg`);
    expect(
      await count(
        `select count(*) as n from media where uploader_id = '${rina}' and status = 'pending'`,
      ),
    ).toBe(1);
  });

  it("refuses uploads before the event starts, after uploads close, and from waiting accounts", async () => {
    await expect(putFile(rina, `${rina}/${upcoming}/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(putFile(rina, `${rina}/${closed}/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      addMedia(rina, closed, `${rina}/${closed}/b.jpg`),
    ).rejects.toThrow(/row-level security/);
    await expect(putFile(waiting, `${waiting}/${open}/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
  });

  it("refuses files in someone else's folder, another event's folder, or anywhere else", async () => {
    await expect(putFile(rina, `${tanvir}/${open}/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(putFile(rina, `${rina}/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(putFile(rina, `${rina}/${open}/deep/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(putFile(rina, `admin/events/b.jpg`)).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      addMedia(rina, open, `${rina}/${closed}/c.jpg`),
    ).rejects.toThrow(/row-level security/);
    await expect(
      addMedia(rina, open, `${tanvir}/${open}/c.jpg`),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses a member marking their own upload approved, or a very long caption", async () => {
    await expect(
      asWebsite(rina, () =>
        db.query(
          "insert into media (event_id, uploader_id, type, storage_path, status) values ($1, $2, 'image', $3, 'approved')",
          [open, rina, `${rina}/${open}/d.jpg`],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      addMedia(rina, open, `${rina}/${open}/e.jpg`, "x".repeat(501)),
    ).rejects.toThrow(/media_caption_length/);
  });

  it("shows only approved photos, with who shared them, and only to approved members", async () => {
    expect((await memories(tanvir, open)).rows).toEqual([]);

    await db.query(
      "update media set status = 'approved' where storage_path = $1",
      [`${rina}/${open}/a.jpg`],
    );
    const seen = await memories(tanvir, open);
    expect(
      seen.rows.map((r) => [r.storage_path, r.shared_by, Number(r.total)]),
    ).toEqual([[`${rina}/${open}/a.jpg`, "rina", 1]]);

    expect((await memories(waiting, open)).rows).toEqual([]);
    await db.exec("set role anon");
    try {
      await expect(
        db.query("select * from event_memories($1)", [open]),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });

  it("lets a member remove their own file only until it has been reviewed", async () => {
    await putFile(rina, `${rina}/${open}/f.jpg`);
    await addMedia(rina, open, `${rina}/${open}/f.jpg`);
    const removed = await asWebsite(rina, () =>
      db.query(
        "delete from storage.objects where name = any($1) returning name",
        [[`${rina}/${open}/a.jpg`, `${rina}/${open}/f.jpg`]],
      ),
    );
    expect(removed.rows).toEqual([{ name: `${rina}/${open}/f.jpg` }]);

    const others = await asWebsite(tanvir, () =>
      db.query(
        "delete from storage.objects where name like $1 returning name",
        [`${rina}/%`],
      ),
    );
    expect(others.rows).toEqual([]);
  });
});

describe("photo at sign-up", () => {
  let nadia: string;
  let sumi: string;
  let member: string;
  let blocked: string;
  let admin: string;

  const putFile = (uid: string, name: string) =>
    asWebsite(uid, () =>
      db.query("insert into storage.objects (bucket_id, name) values ('media', $1)", [name]),
    );
  const setPhoto = (uid: string, profile: string, path: string | null) =>
    asWebsite(uid, () =>
      db.query("update join_requests set photo_path = $1 where profile_id = $2 returning profile_id", [path, profile]),
    );
  const JOIN = { full_name: "Someone New", father_name: "A Father", mother_name: "A Mother" };

  beforeAll(async () => {
    await signInAs(null);
    nadia = await newUser("photo-nadia@example.com", JOIN);
    sumi = await newUser("photo-sumi@example.com", JOIN);
    member = await newUser("photo-member@example.com");
    blocked = await newUser("photo-blocked@example.com", JOIN);
    admin = await newUser("photo-admin@example.com");
    await db.query("update profiles set status = 'approved' where id = $1", [member]);
    await db.query("update profiles set status = 'blocked' where id = $1", [blocked]);
    await db.query("update profiles set role = 'admin', status = 'approved' where id = $1", [admin]);
  });

  it("lets someone waiting for approval put a photo in their own join folder and use it", async () => {
    await putFile(nadia, `${nadia}/join/me.webp`);
    expect((await setPhoto(nadia, nadia, `${nadia}/join/me.webp`)).rows).toHaveLength(1);
    expect(
      await count(`select count(*) as n from join_requests where photo_path = '${nadia}/join/me.webp'`),
    ).toBe(1);
    // Admins can see it, to decide whether to use it.
    expect(
      (await asWebsite(admin, () => db.query("select name from storage.objects where name = $1", [`${nadia}/join/me.webp`]))).rows,
    ).toHaveLength(1);
  });

  it("refuses join photos in someone else's folder, deeper folders, or from other accounts", async () => {
    await expect(putFile(nadia, `${sumi}/join/x.webp`)).rejects.toThrow(/row-level security/);
    await expect(putFile(nadia, `${nadia}/join/deep/x.webp`)).rejects.toThrow(/row-level security/);
    await expect(putFile(nadia, `${nadia}/x.webp`)).rejects.toThrow(/row-level security/);
    await expect(putFile(member, `${member}/join/x.webp`)).rejects.toThrow(/row-level security/);
    await expect(putFile(blocked, `${blocked}/join/x.webp`)).rejects.toThrow(/row-level security/);
    // Waiting accounts still can't use the members' folders.
    await expect(putFile(nadia, `${nadia}/suggestions/x.webp`)).rejects.toThrow(/row-level security/);
  });

  it("keeps at most 3 join photos per account", async () => {
    await putFile(sumi, `${sumi}/join/1.webp`);
    await putFile(sumi, `${sumi}/join/2.webp`);
    await putFile(sumi, `${sumi}/join/3.webp`);
    await expect(putFile(sumi, `${sumi}/join/4.webp`)).rejects.toThrow(/row-level security/);
    await asWebsite(sumi, () => db.query("delete from storage.objects where name = $1", [`${sumi}/join/1.webp`]));
    await putFile(sumi, `${sumi}/join/4.webp`);
  });

  it("only points a request at a photo in that member's own join folder", async () => {
    await expect(setPhoto(nadia, nadia, `${sumi}/join/2.webp`)).rejects.toThrow(/join_requests_photo_own_folder/);
    await expect(setPhoto(nadia, nadia, `admin/people/x.webp`)).rejects.toThrow(/join_requests_photo_own_folder/);
    // Nobody changes another member's request.
    expect((await setPhoto(nadia, sumi, `${sumi}/join/2.webp`)).rows).toHaveLength(0);
    expect((await setPhoto(nadia, nadia, null)).rows).toHaveLength(1);
  });
});

describe("members' own photos", () => {
  let linked: string;
  let unlinked: string;
  let other: string;
  let waiting: string;
  let admin: string;
  let me: string;
  let later: string;

  const putFile = (uid: string, name: string) =>
    asWebsite(uid, () => db.query("insert into storage.objects (bucket_id, name) values ('media', $1)", [name]));
  const setMyPhoto = async (uid: string, path: string | null) =>
    (await asWebsite(uid, () => db.query<{ old: string | null }>("select set_my_photo($1) as old", [path]))).rows[0].old;
  const photoOf = async (person: string) =>
    (await db.query<{ photo_path: string | null }>("select photo_path from persons where id = $1", [person])).rows[0].photo_path;
  const canSee = async (uid: string, name: string) =>
    (await asWebsite(uid, () => db.query("select name from storage.objects where name = $1", [name]))).rows.length === 1;

  beforeAll(async () => {
    await signInAs(null);
    linked = await newUser("own-photo-linked@example.com");
    unlinked = await newUser("own-photo-unlinked@example.com");
    other = await newUser("own-photo-other@example.com");
    waiting = await newUser("own-photo-waiting@example.com");
    admin = await newUser("own-photo-admin@example.com");
    me = (await db.query<{ id: string }>("insert into persons (full_name, photo_path) values ('Linked Member', 'admin/people/old.webp') returning id")).rows[0].id;
    later = (await db.query<{ id: string }>("insert into persons (full_name) values ('Unlinked Member') returning id")).rows[0].id;
    await db.query("update profiles set status = 'approved' where id = any($1)", [[linked, unlinked, other]]);
    await db.query("update profiles set person_id = $1 where id = $2", [me, linked]);
    await db.query("update profiles set role = 'admin', status = 'approved' where id = $1", [admin]);
  });

  it("puts a linked member's photo straight onto their tree entry, and others can see it", async () => {
    await putFile(linked, `${linked}/profile/a.webp`);
    expect(await setMyPhoto(linked, `${linked}/profile/a.webp`)).toBe("admin/people/old.webp");
    expect(await photoOf(me)).toBe(`${linked}/profile/a.webp`);
    expect(await canSee(other, `${linked}/profile/a.webp`)).toBe(true);
    expect(await canSee(waiting, `${linked}/profile/a.webp`)).toBe(false);
  });

  it("keeps an unlinked member's photo on their account until an admin links them", async () => {
    await putFile(unlinked, `${unlinked}/profile/b.webp`);
    expect(await setMyPhoto(unlinked, `${unlinked}/profile/b.webp`)).toBeNull();
    expect(await canSee(other, `${unlinked}/profile/b.webp`)).toBe(false);

    await asWebsite(admin, () => db.query("update profiles set person_id = $1 where id = $2", [later, unlinked]));
    expect(await photoOf(later)).toBe(`${unlinked}/profile/b.webp`);
    expect(
      (await db.query<{ photo_path: string | null }>("select photo_path from profiles where id = $1", [unlinked])).rows[0].photo_path,
    ).toBeNull();
    expect(await canSee(other, `${unlinked}/profile/b.webp`)).toBe(true);
  });

  it("refuses photos that aren't the member's own upload, and members who aren't approved", async () => {
    await expect(setMyPhoto(linked, `${other}/profile/x.webp`)).rejects.toThrow(/own folder/);
    await expect(setMyPhoto(linked, `${linked}/profile/missing.webp`)).rejects.toThrow(/not been uploaded/);
    await expect(setMyPhoto(waiting, null)).rejects.toThrow(/approved members/);
    await expect(putFile(waiting, `${waiting}/profile/x.webp`)).rejects.toThrow(/row-level security/);
    // Nor can a member point their profile at someone else's file directly.
    await expect(
      asWebsite(other, () => db.query("update profiles set photo_path = $1 where id = $2", [`${linked}/profile/a.webp`, other])),
    ).rejects.toThrow(/profiles_photo_own_folder/);
  });

  it("stops members deleting the photo in use, but not the one it replaced", async () => {
    await putFile(linked, `${linked}/profile/c.webp`);
    expect(await setMyPhoto(linked, `${linked}/profile/c.webp`)).toBe(`${linked}/profile/a.webp`);
    const removed = await asWebsite(linked, () =>
      db.query("delete from storage.objects where name = any($1) returning name", [[`${linked}/profile/a.webp`, `${linked}/profile/c.webp`]]),
    );
    expect(removed.rows).toEqual([{ name: `${linked}/profile/a.webp` }]);
  });

  it("keeps at most 3 files in a member's profile folder, and lets them remove their photo", async () => {
    await putFile(other, `${other}/profile/1.webp`);
    await putFile(other, `${other}/profile/2.webp`);
    await putFile(other, `${other}/profile/3.webp`);
    await expect(putFile(other, `${other}/profile/4.webp`)).rejects.toThrow(/row-level security/);
    expect(await setMyPhoto(linked, null)).toBe(`${linked}/profile/c.webp`);
    expect(await photoOf(me)).toBeNull();
  });
});

describe("removing a member", () => {
  let superAdmin: string;
  let admin: string;
  let otherAdmin: string;

  const remove = (by: string, target: string) =>
    asWebsite(by, () =>
      db.query<{ files: string[] }>("select remove_member($1) as files", [target]),
    );
  const exists = (id: string) =>
    count(`select count(*) as n from auth.users where id = '${id}'`);

  beforeAll(async () => {
    await signInAs(null);
    superAdmin = (
      await db.query<{ id: string }>("select id from profiles where is_super_admin")
    ).rows[0].id;
    admin = await newUser("removeadmin@example.com");
    otherAdmin = await newUser("removeadmin2@example.com");
    await db.query(
      "update profiles set role = 'admin', status = 'approved' where id = any($1)",
      [[admin, otherAdmin]],
    );
  });

  it("deletes the account but keeps their place in the tree and shared photos", async () => {
    const user = await newUser("leaving@example.com");
    const person = (
      await db.query<{ id: string }>(
        "insert into persons (full_name) values ('Leaving Person') returning id",
      )
    ).rows[0].id;
    await db.query("update profiles set status = 'approved', person_id = $2 where id = $1", [
      user,
      person,
    ]);
    const own = `${user}/profile/old.webp`;
    const tree = `${user}/profile/in-tree.webp`;
    await db.query(
      "insert into storage.objects (bucket_id, name) values ('media', $1), ('media', $2)",
      [own, tree],
    );
    await db.query("update persons set photo_path = $2 where id = $1", [person, tree]);

    const { rows } = await remove(admin, user);
    expect(rows[0].files).toEqual([own]);
    expect(await exists(user)).toBe(0);
    expect(await count(`select count(*) as n from profiles where id = '${user}'`)).toBe(0);
    expect(await count(`select count(*) as n from persons where id = '${person}'`)).toBe(1);
  });

  it("only lets admins remove members", async () => {
    const member = await newUser("notadmin@example.com");
    const target = await newUser("target@example.com");
    await db.query("update profiles set status = 'approved' where id = $1", [member]);
    await expect(remove(member, target)).rejects.toThrow(/Only admins/);
    expect(await exists(target)).toBe(1);
  });

  it("protects the super admin, yourself, and admins from ordinary admins", async () => {
    await expect(remove(admin, superAdmin)).rejects.toThrow(/super admin/);
    await expect(remove(admin, admin)).rejects.toThrow(/your own account/);
    await expect(remove(admin, otherAdmin)).rejects.toThrow(/Only the super admin/);
    expect(await exists(otherAdmin)).toBe(1);
  });

  it("lets the super admin remove an admin", async () => {
    await remove(superAdmin, otherAdmin);
    expect(await exists(otherAdmin)).toBe(0);
  });
});

describe("liking memories", () => {
  let event: string;
  let photo: string;
  let hidden: string;
  let ana: string;
  let bilal: string;
  let waiting: string;

  const toggle = (uid: string, target: string) =>
    asWebsite(uid, () =>
      db.query<{ liked: boolean; likes: number }>("select * from toggle_like($1)", [target]),
    ).then((r) => ({ liked: r.rows[0].liked, likes: Number(r.rows[0].likes) }));
  const seen = (uid: string) =>
    asWebsite(uid, () =>
      db.query<{ id: string; likes: number; liked: boolean }>(
        "select id, likes, liked from event_memories($1)",
        [event],
      ),
    ).then((r) => r.rows.map((x) => ({ id: x.id, likes: Number(x.likes), liked: x.liked })));

  beforeAll(async () => {
    await signInAs(null);
    ana = await newUser("ana-likes@example.com");
    bilal = await newUser("bilal-likes@example.com");
    waiting = await newUser("waiting-likes@example.com");
    await db.query("update profiles set status = 'approved' where id = any($1)", [[ana, bilal]]);
    event = (
      await db.query<{ id: string }>(
        "insert into events (slug, title, year, status) values ('likes-2025', 'Likes', 2025, 'ongoing') returning id",
      )
    ).rows[0].id;
    const add = async (path: string, status: string) =>
      (
        await db.query<{ id: string }>(
          "insert into media (event_id, uploader_id, type, storage_path, status) values ($1, $2, 'image', $3, $4) returning id",
          [event, ana, path, status],
        )
      ).rows[0].id;
    photo = await add(`${ana}/${event}/liked.jpg`, "approved");
    hidden = await add(`${ana}/${event}/pending.jpg`, "pending");
  });

  it("likes and unlikes, and counts everyone's likes", async () => {
    expect(await toggle(ana, photo)).toEqual({ liked: true, likes: 1 });
    expect(await toggle(bilal, photo)).toEqual({ liked: true, likes: 2 });
    expect(await seen(ana)).toEqual([{ id: photo, likes: 2, liked: true }]);
    expect(await toggle(ana, photo)).toEqual({ liked: false, likes: 1 });
    expect(await seen(ana)).toEqual([{ id: photo, likes: 1, liked: false }]);
    expect(await seen(bilal)).toEqual([{ id: photo, likes: 1, liked: true }]);
  });

  it("only lets approved members like approved photos", async () => {
    await expect(toggle(waiting, photo)).rejects.toThrow(/Only family members/);
    await expect(toggle(bilal, hidden)).rejects.toThrow(/not available/);
  });

  it("keeps the likes table out of direct reach", async () => {
    // Supabase grants table access by default and row-level security then shows nothing;
    // here, without those default grants, it's refused outright. Either way: nothing leaks.
    const rows = await asWebsite(bilal, () => db.query("select * from media_likes")).then(
      (r) => r.rows,
      (e: Error) => (/permission denied/.test(e.message) ? [] : Promise.reject(e)),
    );
    expect(rows).toEqual([]);
  });
});
