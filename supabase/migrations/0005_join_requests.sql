-- Joining the family site: what a new member tells us at sign-up, how they place
-- themselves in the tree while they wait, and how an admin approves them into it.

-- ---------------------------------------------------------------------------
-- The request: filled in at sign-up, kept until an admin approves it.
-- ---------------------------------------------------------------------------
create table public.join_requests (
  profile_id        uuid primary key references public.profiles (id) on delete cascade,
  full_name         text not null,
  full_name_bn      text,
  gender            public.gender,
  birth_date        date,
  bio               text,
  father_name       text,
  mother_name       text,
  spouse_names      text[] not null default '{}',
  children          jsonb  not null default '[]',   -- [{ "name": "...", "gender": "male" | "female" | null }]
  -- Who they say they are in the tree, chosen from the search below (an admin checks these).
  self_person_id    uuid references public.persons (id) on delete set null,
  father_person_id  uuid references public.persons (id) on delete set null,
  mother_person_id  uuid references public.persons (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint join_requests_sizes check (
    length(full_name) between 1 and 120
    and coalesce(length(full_name_bn), 0) <= 120
    and coalesce(length(bio), 0) <= 2000
    and coalesce(length(father_name), 0) <= 120
    and coalesce(length(mother_name), 0) <= 120
    and coalesce(array_length(spouse_names, 1), 0) <= 6
    and jsonb_typeof(children) = 'array'
    and jsonb_array_length(children) <= 30
  )
);

create trigger join_requests_touch before update on public.join_requests
  for each row execute function public.touch_updated_at();

-- Sign-up sends the details as user metadata under "join"; copy them into a request.
-- A malformed request is dropped rather than blocking the account (the form validates first).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := new.raw_user_meta_data -> 'join';
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email);

  if jsonb_typeof(j) = 'object' then
    begin
      insert into public.join_requests
        (profile_id, full_name, full_name_bn, gender, birth_date, bio, father_name, mother_name, spouse_names, children)
      values (
        new.id,
        coalesce(nullif(btrim(j ->> 'full_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'Unknown'),
        nullif(btrim(j ->> 'full_name_bn'), ''),
        (nullif(j ->> 'gender', ''))::public.gender,
        (nullif(j ->> 'birth_date', ''))::date,
        nullif(btrim(j ->> 'bio'), ''),
        nullif(btrim(j ->> 'father_name'), ''),
        nullif(btrim(j ->> 'mother_name'), ''),
        coalesce(
          (select array_agg(btrim(s)) from jsonb_array_elements_text(
             case when jsonb_typeof(j -> 'spouse_names') = 'array' then j -> 'spouse_names' else '[]' end) s
           where btrim(s) <> ''),
          '{}'),
        coalesce(
          (select jsonb_agg(jsonb_build_object(
                    'name', btrim(c ->> 'name'),
                    'gender', case when c ->> 'gender' in ('male', 'female') then c ->> 'gender' end))
             from jsonb_array_elements(
               case when jsonb_typeof(j -> 'children') = 'array' then j -> 'children' else '[]' end) c
            where jsonb_typeof(c) = 'object' and btrim(coalesce(c ->> 'name', '')) <> ''),
          '[]')
      );
    exception when others then
      raise warning 'join request for % was not saved: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

alter table public.join_requests enable row level security;

-- New members see and correct their own request while they wait; admins see all of them.
create policy "read own request or admin" on public.join_requests for select
  using (profile_id = auth.uid() or public.is_admin());
create policy "edit own pending request or admin" on public.join_requests for update
  using (
    public.is_admin()
    or (profile_id = auth.uid()
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'pending'))
  );
create policy "admins delete requests" on public.join_requests for delete using (public.is_admin());

grant select, delete on public.join_requests to authenticated;
grant update (full_name, full_name_bn, gender, birth_date, bio, father_name, mother_name, spouse_names, children,
              self_person_id, father_person_id, mother_person_id)
  on public.join_requests to authenticated;

-- ---------------------------------------------------------------------------
-- Finding yourself in the tree before you're approved.
-- People waiting for approval can't read the tree, so this gives them just enough
-- to recognise someone: name, birth year and parents' names. At most 8 at a time,
-- and only for signed-in accounts that aren't blocked.
-- Pass q (3+ letters) to search by name, or ids to look up people already chosen.
-- ---------------------------------------------------------------------------
create function public.join_find_people(q text default null, ids uuid[] default null)
returns table (id uuid, full_name text, full_name_bn text, gender public.gender, birth_year int, parents text, taken boolean)
language sql stable security definer set search_path = '' as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(q, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(q, '')) as raw
  )
  select p.id, p.full_name, p.full_name_bn, p.gender,
         extract(year from p.birth_date)::int,
         (select string_agg(pa.full_name, ' & ' order by pa.gender = 'female', pa.full_name)
            from public.relationships r join public.persons pa on pa.id = r.person_a
           where r.type = 'parent_of' and r.person_b = p.id),
         exists (select 1 from public.profiles a where a.person_id = p.id)
    from public.persons p, term t
   where exists (select 1 from public.profiles me where me.id = auth.uid() and me.status <> 'blocked')
     and (
       (ids is not null and p.id = any (ids))
       or (ids is null and length(t.raw) >= 3
           and (p.full_name ilike t.pattern or p.full_name_bn ilike t.pattern or p.nickname ilike t.pattern))
     )
   order by p.full_name ilike t.raw || '%' desc, p.full_name
   limit 8;
$$;

revoke execute on function public.join_find_people(text, uuid[]) from public, anon;
grant execute on function public.join_find_people(text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Approving a request: adds the member and the relatives they named to the tree,
-- links the account to their entry and approves it, all at once (or not at all).
--
-- plan says, for each person in the request, which tree entry to use:
--   "new"  add them as a new person     "skip"  leave them out     "<uuid>"  an existing person
--   { "self": ..., "father": ..., "mother": ...,
--     "spouses":  [ ... one per spouse_names entry ... ],
--     "children": [ { "person": ..., "other_parent": <index into spouses> | null }, ... ] }
-- Runs with the caller's rights, so the usual admin rules apply.
-- ---------------------------------------------------------------------------
create function public.join_resolve(choice text, name text, g public.gender, branch uuid)
returns uuid
language plpgsql set search_path = '' as $$
declare
  found uuid;
begin
  if choice is null or choice = 'skip' then
    return null;
  elsif choice = 'new' then
    if coalesce(btrim(name), '') = '' then return null; end if;
    insert into public.persons (full_name, gender, branch_id, created_by)
    values (btrim(name), g, branch, auth.uid())
    returning id into found;
    return found;
  end if;
  select p.id into found from public.persons p where p.id = choice::uuid;
  if found is null then raise exception 'That person is no longer in the family tree'; end if;
  return found;
end;
$$;

create function public.join_link(a uuid, b uuid, t public.relationship_type)
returns void
language sql set search_path = '' as $$
  insert into public.relationships (person_a, person_b, type)
  select case when t = 'spouse_of' then least(a, b) else a end,
         case when t = 'spouse_of' then greatest(a, b) else b end,
         t
   where a is not null and b is not null and a <> b
  on conflict (person_a, person_b, type) do nothing;
$$;

create function public.approve_join_request(target uuid, plan jsonb)
returns uuid
language plpgsql set search_path = '' as $$
declare
  r        public.join_requests;
  father   uuid;
  mother   uuid;
  me       uuid;
  branch   uuid;
  partner  public.gender;
  spouses  uuid[] := '{}';
  child    uuid;
  other    int;
  i        int;
begin
  if not public.is_admin() then
    raise exception 'Only admins can approve members';
  end if;
  select * into r from public.join_requests where profile_id = target;
  if not found then raise exception 'This member has no join request'; end if;

  father := public.join_resolve(plan ->> 'father', r.father_name, 'male', null);
  mother := public.join_resolve(plan ->> 'mother', r.mother_name, 'female', null);
  select coalesce(
           (select branch_id from public.persons where id = father),
           (select branch_id from public.persons where id = mother))
    into branch;

  -- The member themselves: a new entry, or an existing one with any blanks filled in.
  if plan ->> 'self' = 'new' then
    insert into public.persons (full_name, full_name_bn, gender, birth_date, bio, branch_id, created_by)
    values (r.full_name, r.full_name_bn, r.gender, r.birth_date, r.bio, branch, auth.uid())
    returning id into me;
  else
    me := public.join_resolve(plan ->> 'self', r.full_name, r.gender, branch);
    if me is null then raise exception 'Choose who this member is in the family tree'; end if;
    update public.persons p set
      full_name_bn = coalesce(p.full_name_bn, r.full_name_bn),
      gender       = coalesce(p.gender, r.gender),
      birth_date   = coalesce(p.birth_date, r.birth_date),
      bio          = coalesce(p.bio, r.bio)
    where p.id = me;
    select coalesce(branch, p.branch_id) into branch from public.persons p where p.id = me;
  end if;

  perform public.join_link(father, me, 'parent_of');
  perform public.join_link(mother, me, 'parent_of');
  perform public.join_link(father, mother, 'spouse_of');

  partner := case r.gender when 'male' then 'female'::public.gender when 'female' then 'male'::public.gender end;
  for i in 0 .. coalesce(array_length(r.spouse_names, 1), 0) - 1 loop
    spouses := spouses || public.join_resolve(plan -> 'spouses' ->> i, r.spouse_names[i + 1], partner, null);
    perform public.join_link(me, spouses[i + 1], 'spouse_of');
  end loop;

  for i in 0 .. jsonb_array_length(r.children) - 1 loop
    child := public.join_resolve(
      plan -> 'children' -> i ->> 'person',
      r.children -> i ->> 'name',
      (r.children -> i ->> 'gender')::public.gender,
      branch);
    perform public.join_link(me, child, 'parent_of');
    other := (plan -> 'children' -> i ->> 'other_parent')::int;
    if other is not null then
      perform public.join_link(spouses[other + 1], child, 'parent_of');
    end if;
  end loop;

  update public.profiles set status = 'approved', person_id = me where id = target;
  delete from public.join_requests where profile_id = target;
  return me;
end;
$$;

revoke execute on function public.join_resolve(text, text, public.gender, uuid) from public, anon;
revoke execute on function public.join_link(uuid, uuid, public.relationship_type) from public, anon;
revoke execute on function public.approve_join_request(uuid, jsonb) from public, anon;
grant execute on function public.join_resolve(text, text, public.gender, uuid) to authenticated;
grant execute on function public.join_link(uuid, uuid, public.relationship_type) to authenticated;
grant execute on function public.approve_join_request(uuid, jsonb) to authenticated;
