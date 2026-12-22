-- Shikorer Shondhane: initial schema
-- Run in the Supabase SQL editor, or with `supabase db push`.

-- ─────────────────────────────────────────────────────────────
-- Types
-- ─────────────────────────────────────────────────────────────
create type public.user_role         as enum ('member', 'admin');
create type public.member_status     as enum ('pending', 'approved', 'blocked');
create type public.gender            as enum ('male', 'female', 'other');
create type public.relationship_type as enum ('parent_of', 'spouse_of');
create type public.media_type        as enum ('image', 'video');
create type public.media_status      as enum ('pending', 'approved', 'rejected');

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

-- One row per login account. Created automatically on sign-up.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text,
  phone       text,
  role        public.user_role     not null default 'member',
  status      public.member_status not null default 'pending',
  person_id   uuid unique,          -- the tree entry this account belongs to (set by an admin)
  created_at  timestamptz not null default now()
);

create table public.branches (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  name_bn         text,
  description     text,
  root_person_id  uuid,
  created_at      timestamptz not null default now()
);

-- One row per person in the family tree. Most people never have an account.
create table public.persons (
  id            uuid primary key default gen_random_uuid(),
  full_name     text not null,
  full_name_bn  text,
  nickname      text,
  gender        public.gender,
  birth_date    date,
  death_date    date,
  is_deceased   boolean not null default false,
  bio           text,
  photo_path    text,               -- path in the `media` storage bucket
  branch_id     uuid references public.branches (id) on delete set null,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.branches
  add constraint branches_root_person_fk
  foreign key (root_person_id) references public.persons (id) on delete set null;

alter table public.profiles
  add constraint profiles_person_fk
  foreign key (person_id) references public.persons (id) on delete set null;

-- Edges of the family graph.
--   parent_of: person_a is a parent of person_b
--   spouse_of: person_a and person_b are married (stored once, smaller id first)
create table public.relationships (
  id          uuid primary key default gen_random_uuid(),
  person_a    uuid not null references public.persons (id) on delete cascade,
  person_b    uuid not null references public.persons (id) on delete cascade,
  type        public.relationship_type not null,
  created_at  timestamptz not null default now(),
  constraint relationships_not_self   check (person_a <> person_b),
  constraint relationships_spouse_ord check (type <> 'spouse_of' or person_a < person_b),
  constraint relationships_unique     unique (person_a, person_b, type)
);
create index relationships_person_b_idx on public.relationships (person_b, type);

create table public.events (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  title_bn     text,
  year         int  not null,
  event_date   date,
  location     text,
  description  text,
  cover_path   text,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index events_year_idx on public.events (year desc);

create table public.media (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  uploader_id   uuid references public.profiles (id) on delete set null,
  type          public.media_type   not null,
  storage_path  text not null unique,   -- `<uploader_id>/<event_id>/<file>` in the `media` bucket
  caption       text,
  status        public.media_status not null default 'pending',
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index media_event_status_idx on public.media (event_id, status);

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'approved'
  );
$$;

create function public.is_approved_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
  );
$$;

-- Create a profile whenever someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Members may edit their own name/phone, but only admins may change
-- role, status or person_id. (SQL editor / service role have no auth.uid()
-- and are allowed, so you can bootstrap the first admin.)
create function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role      is distinct from old.role
    or new.status    is distinct from old.status
    or new.person_id is distinct from old.person_id then
      raise exception 'Only admins can change role, status or linked person';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger persons_touch_updated_at
  before update on public.persons
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Tree queries (security invoker: row-level security still applies)
-- ─────────────────────────────────────────────────────────────

-- Everyone descended from `root`, with generation depth (1 = children).
create function public.get_descendants(root uuid, max_depth int default 30)
returns table (person_id uuid, depth int)
language sql stable as $$
  with recursive d as (
    select r.person_b as person_id, 1 as depth
    from public.relationships r
    where r.person_a = root and r.type = 'parent_of'
    union
    select r.person_b, d.depth + 1
    from public.relationships r
    join d on r.person_a = d.person_id
    where r.type = 'parent_of' and d.depth < max_depth
  )
  select person_id, min(depth)::int from d group by person_id;
$$;

-- Everyone `root` descends from, with generation depth (1 = parents).
create function public.get_ancestors(root uuid, max_depth int default 30)
returns table (person_id uuid, depth int)
language sql stable as $$
  with recursive a as (
    select r.person_a as person_id, 1 as depth
    from public.relationships r
    where r.person_b = root and r.type = 'parent_of'
    union
    select r.person_a, a.depth + 1
    from public.relationships r
    join a on r.person_b = a.person_id
    where r.type = 'parent_of' and a.depth < max_depth
  )
  select person_id, min(depth)::int from a group by person_id;
$$;

-- ─────────────────────────────────────────────────────────────
-- Row-level security
--   Events list:            public
--   Tree, people, media:    approved members only (privacy of living relatives)
--   All writes to the tree: admins only
--   Uploads:                approved members, held as `pending` until an admin approves
-- ─────────────────────────────────────────────────────────────
alter table public.profiles      enable row level security;
alter table public.branches      enable row level security;
alter table public.persons       enable row level security;
alter table public.relationships enable row level security;
alter table public.events        enable row level security;
alter table public.media         enable row level security;

-- profiles
create policy "read own profile or admin"  on public.profiles for select
  using (id = auth.uid() or public.is_admin());
create policy "update own profile or admin" on public.profiles for update
  using (id = auth.uid() or public.is_admin());

-- branches / persons / relationships
create policy "members read branches" on public.branches for select using (public.is_approved_member());
create policy "admins write branches" on public.branches for all
  using (public.is_admin()) with check (public.is_admin());

create policy "members read persons" on public.persons for select using (public.is_approved_member());
create policy "admins write persons" on public.persons for all
  using (public.is_admin()) with check (public.is_admin());

create policy "members read relationships" on public.relationships for select using (public.is_approved_member());
create policy "admins write relationships" on public.relationships for all
  using (public.is_admin()) with check (public.is_admin());

-- events
create policy "anyone reads events" on public.events for select using (true);
create policy "admins write events" on public.events for all
  using (public.is_admin()) with check (public.is_admin());

-- media
create policy "read approved, own, or admin" on public.media for select
  using (
    (status = 'approved' and public.is_approved_member())
    or uploader_id = auth.uid()
    or public.is_admin()
  );
create policy "members upload as pending" on public.media for insert
  with check (
    public.is_approved_member()
    and uploader_id = auth.uid()
    and status = 'pending'
    and split_part(storage_path, '/', 1) = auth.uid()::text
  );
create policy "admins update media" on public.media for update
  using (public.is_admin()) with check (public.is_admin());
create policy "delete own pending or admin" on public.media for delete
  using ((uploader_id = auth.uid() and status = 'pending') or public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Storage: one private bucket. Files are served through signed URLs.
--   Member uploads:    <user_id>/<event_id>/<filename>
--   Admin assets:      admin/...  (event covers, person photos)
-- Note: Supabase's free plan caps uploads at 50 MB per file regardless
-- of the bucket limit below; raise it in project settings on a paid plan.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', false, 524288000,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif',
        'video/mp4','video/quicktime','video/webm']
);

create policy "members upload to own folder" on storage.objects for insert
  with check (
    bucket_id = 'media'
    and public.is_approved_member()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "admins upload anywhere" on storage.objects for insert
  with check (bucket_id = 'media' and public.is_admin());

create policy "read approved, own, or admin files" on storage.objects for select
  using (
    bucket_id = 'media' and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
      or (public.is_approved_member() and (
            (storage.foldername(name))[1] = 'admin'
            or exists (select 1 from public.media m
                       where m.storage_path = objects.name and m.status = 'approved')
          ))
    )
  );

create policy "delete own or admin files" on storage.objects for delete
  using (
    bucket_id = 'media' and (
      public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text
    )
  );
