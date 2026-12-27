-- Recording family who have passed away.
--  1. At sign-up, a new member can say which of the relatives they name have passed away (and when, if known).
--  2. Approved members can suggest corrections and missing relatives for anyone in the tree;
--     an admin reviews each suggestion before it changes anything.

-- ===========================================================================
-- 1. Passed away, in join requests
-- ===========================================================================

-- Keys: "father", "mother", "spouse_<i>", "child_<i>" (indexes into spouse_names / children).
-- Value: date of death as "YYYY-MM-DD", or null when unknown. A missing key means living.
alter table public.join_requests add column if not exists passed_away jsonb not null default '{}';
alter table public.join_requests drop constraint if exists join_requests_passed_away;
alter table public.join_requests add constraint join_requests_passed_away check (jsonb_typeof(passed_away) = 'object');
grant update (passed_away) on public.join_requests to authenticated;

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
        (profile_id, full_name, full_name_bn, gender, birth_date, bio, father_name, mother_name, spouse_names, children, passed_away)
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
          '[]'),
        -- Only known keys; a date that isn't a date makes the whole request malformed (caught below).
        coalesce(
          (select jsonb_object_agg(k, case when v is null or v = '' then 'null'::jsonb else to_jsonb(v::date::text) end)
             from jsonb_each_text(
               case when jsonb_typeof(j -> 'passed_away') = 'object' then j -> 'passed_away' else '{}' end) e (k, v)
            where k ~ '^(father|mother|spouse_[0-9]+|child_[0-9]+)$'),
          '{}')
      );
    exception when others then
      raise warning 'join request for % was not saved: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

-- Marks someone as passed away from a request's passed_away entry, filling the date only if it's blank.
create or replace function public.join_mark_passed_away(person uuid, info jsonb, key text)
returns void
language sql set search_path = '' as $$
  update public.persons p
     set is_deceased = true,
         death_date  = coalesce(p.death_date, (nullif(info ->> key, ''))::date)
   where p.id = person and info ? key;
$$;

revoke execute on function public.join_mark_passed_away(uuid, jsonb, text) from public, anon;
grant execute on function public.join_mark_passed_away(uuid, jsonb, text) to authenticated;

-- As in 0005, plus recording who has passed away.
create or replace function public.approve_join_request(target uuid, plan jsonb)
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
  perform public.join_mark_passed_away(father, r.passed_away, 'father');
  perform public.join_mark_passed_away(mother, r.passed_away, 'mother');
  select coalesce(
           (select branch_id from public.persons where id = father),
           (select branch_id from public.persons where id = mother))
    into branch;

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
    perform public.join_mark_passed_away(spouses[i + 1], r.passed_away, 'spouse_' || i);
  end loop;

  for i in 0 .. jsonb_array_length(r.children) - 1 loop
    child := public.join_resolve(
      plan -> 'children' -> i ->> 'person',
      r.children -> i ->> 'name',
      (r.children -> i ->> 'gender')::public.gender,
      branch);
    perform public.join_link(me, child, 'parent_of');
    perform public.join_mark_passed_away(child, r.passed_away, 'child_' || i);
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

-- ===========================================================================
-- 2. Suggestions from members
-- ===========================================================================

create type public.suggestion_kind   as enum ('edit', 'add_relative');
create type public.suggestion_status as enum ('pending', 'approved', 'rejected');

create table public.suggestions (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid default auth.uid() references public.profiles (id) on delete set null,
  -- Who the suggestion is about (for add_relative: the person the new relative is added to).
  person_id    uuid not null references public.persons (id) on delete cascade,
  kind         public.suggestion_kind not null,
  -- edit:          the changed fields, e.g. { "death_date": "1995-03-02", "is_deceased": true, "bio": "..." }
  -- add_relative:  { "relation": "father" | "mother" | "spouse" | "child" | "sibling",
  --                  "full_name": "...", ...the same fields..., "other_parent_id": uuid | null }
  changes      jsonb not null default '{}',
  -- A photo the member uploaded, in their own storage folder (<user_id>/suggestions/...).
  photo_path   text,
  note         text,                 -- how they know, or anything else for the admins
  status       public.suggestion_status not null default 'pending',
  admin_note   text,
  reviewed_by  uuid references public.profiles (id) on delete set null,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  constraint suggestions_sizes check (
    jsonb_typeof(changes) = 'object'
    and octet_length(changes::text) <= 20000
    and coalesce(length(note), 0) <= 2000
    and coalesce(length(admin_note), 0) <= 2000
  )
);

create index suggestions_pending on public.suggestions (created_at) where status = 'pending';
create index suggestions_person  on public.suggestions (person_id);

alter table public.suggestions enable row level security;

-- Approved members send suggestions as themselves, still pending, with photos only from their own folder.
create policy "members send suggestions" on public.suggestions for insert
  with check (
    public.is_approved_member()
    and author_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null and reviewed_at is null and admin_note is null
    and (photo_path is null or split_part(photo_path, '/', 1) = auth.uid()::text)
  );
create policy "read own suggestions or admin" on public.suggestions for select
  using (author_id = auth.uid() or public.is_admin());
create policy "admins review suggestions" on public.suggestions for update
  using (public.is_admin()) with check (public.is_admin());
create policy "withdraw own pending or admin" on public.suggestions for delete
  using (public.is_admin() or (author_id = auth.uid() and status = 'pending'));

grant select, insert, update, delete on public.suggestions to authenticated;

-- ---------------------------------------------------------------------------
-- Applying a suggestion. The admin may adjust `changes` first; `photo` is the
-- photo's new path under admin/ (the app copies it there), or null.
-- Everything happens at once or not at all. Returns the person edited or added.
-- ---------------------------------------------------------------------------
create function public.apply_suggestion(sid uuid, changes jsonb, photo text default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  s         public.suggestions;
  target    public.persons;
  added     uuid;
  relation  text := changes ->> 'relation';
  other     uuid := (nullif(changes ->> 'other_parent_id', ''))::uuid;
  death     date := (nullif(changes ->> 'death_date', ''))::date;
  parent    uuid;
  n         int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins can apply suggestions';
  end if;
  select * into s from public.suggestions where id = sid for update;
  if not found then raise exception 'Suggestion not found'; end if;
  if s.status <> 'pending' then raise exception 'This suggestion has already been reviewed'; end if;
  select * into target from public.persons where id = s.person_id;
  if photo is not null and split_part(photo, '/', 1) <> 'admin' then
    raise exception 'Photos must be copied to the admin folder first';
  end if;

  if s.kind = 'edit' then
    update public.persons p set
      full_name    = case when changes ? 'full_name' then coalesce(nullif(btrim(changes ->> 'full_name'), ''), p.full_name) else p.full_name end,
      full_name_bn = case when changes ? 'full_name_bn' then nullif(btrim(changes ->> 'full_name_bn'), '') else p.full_name_bn end,
      nickname     = case when changes ? 'nickname' then nullif(btrim(changes ->> 'nickname'), '') else p.nickname end,
      gender       = case when changes ? 'gender' then (nullif(changes ->> 'gender', ''))::public.gender else p.gender end,
      birth_date   = case when changes ? 'birth_date' then (nullif(changes ->> 'birth_date', ''))::date else p.birth_date end,
      death_date   = case when changes ? 'death_date' then death else p.death_date end,
      is_deceased  = case
                       when changes ? 'death_date' and death is not null then true
                       when changes ? 'is_deceased' then (changes ->> 'is_deceased')::boolean
                       else p.is_deceased end,
      bio          = case when changes ? 'bio' then nullif(btrim(changes ->> 'bio'), '') else p.bio end,
      photo_path   = coalesce(photo, p.photo_path)
    where p.id = target.id;
    added := target.id;

  else
    if coalesce(btrim(changes ->> 'full_name'), '') = '' then raise exception 'The new relative needs a name'; end if;
    if relation is null or relation not in ('father', 'mother', 'spouse', 'child', 'sibling') then
      raise exception 'Unknown relation: %', coalesce(relation, '(none)');
    end if;
    if relation = 'sibling' and not exists (
         select 1 from public.relationships where type = 'parent_of' and person_b = target.id) then
      raise exception 'Add % parents to the tree first; a brother or sister is added as their child', target.full_name;
    end if;

    insert into public.persons (full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio,
                                photo_path, branch_id, created_by)
    values (
      btrim(changes ->> 'full_name'),
      nullif(btrim(changes ->> 'full_name_bn'), ''),
      nullif(btrim(changes ->> 'nickname'), ''),
      case relation when 'father' then 'male'::public.gender when 'mother' then 'female'::public.gender
                    else (nullif(changes ->> 'gender', ''))::public.gender end,
      (nullif(changes ->> 'birth_date', ''))::date,
      death,
      death is not null or coalesce((changes ->> 'is_deceased')::boolean, false),
      nullif(btrim(changes ->> 'bio'), ''),
      photo,
      case when relation = 'spouse' then null else target.branch_id end,
      auth.uid()
    )
    returning id into added;

    case relation
      when 'father', 'mother' then
        perform public.join_link(added, target.id, 'parent_of');
        perform public.join_link(added, other, 'spouse_of');      -- married to the parent already there
      when 'spouse' then
        perform public.join_link(target.id, added, 'spouse_of');
      when 'child' then
        perform public.join_link(target.id, added, 'parent_of');
        perform public.join_link(other, added, 'parent_of');      -- the child's other parent
      when 'sibling' then
        -- Child of the parents chosen, or of all of the person's parents.
        for parent in
          select r.person_a from public.relationships r
           where r.type = 'parent_of' and r.person_b = target.id
             and (other is null or r.person_a = other)
        loop
          perform public.join_link(parent, added, 'parent_of');
          n := n + 1;
        end loop;
        if n = 0 then raise exception 'Choose one of % parents', target.full_name; end if;
    end case;
  end if;

  update public.suggestions set
    status      = 'approved',
    changes     = apply_suggestion.changes,
    photo_path  = coalesce(photo, suggestions.photo_path),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = sid;
  return added;
end;
$$;

revoke execute on function public.apply_suggestion(uuid, jsonb, text) from public, anon;
grant execute on function public.apply_suggestion(uuid, jsonb, text) to authenticated;
