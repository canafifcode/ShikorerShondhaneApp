-- One super admin who other admins can't remove, block, demote or edit.
-- Only the super admin can make or remove admins, or block/unblock an admin.
-- The super admin flag can't be changed from the website, only here in the SQL editor.

alter table public.profiles
  add column is_super_admin boolean not null default false;

-- At most one super admin.
create unique index profiles_one_super_admin on public.profiles (is_super_admin) where is_super_admin;

-- The super admin is always an approved admin (so they can't be demoted or blocked, even by themselves).
alter table public.profiles
  add constraint profiles_super_admin_is_admin
  check (not is_super_admin or (role = 'admin' and status = 'approved'));

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_super_admin
  );
$$;
grant execute on function public.is_super_admin() to authenticated;

-- Replaces the rules from 0001. Requests from the website carry auth.uid();
-- the SQL editor and service role don't, and are allowed everything.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.is_super_admin is distinct from old.is_super_admin then
    raise exception 'The super admin can only be changed in the database';
  end if;

  -- Members: only their own name and phone.
  if not public.is_admin() then
    if new.role      is distinct from old.role
    or new.status    is distinct from old.status
    or new.person_id is distinct from old.person_id then
      raise exception 'Only admins can change role, status or linked person';
    end if;
    return new;
  end if;

  -- Admins other than the super admin can't change the super admin's account
  -- (linking it to a person in the tree is allowed).
  if old.is_super_admin and auth.uid() <> old.id then
    if (new.full_name, new.email, new.phone, new.role, new.status)
       is distinct from (old.full_name, old.email, old.phone, old.role, old.status) then
      raise exception 'Only the super admin can change their own account';
    end if;
  end if;

  if not public.is_super_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only the super admin can add or remove admins';
    end if;
    if old.role = 'admin' and new.status is distinct from old.status then
      raise exception 'Only the super admin can block or unblock an admin';
    end if;
  end if;

  return new;
end;
$$;

-- Make the earliest approved admin the super admin (on a fresh project, the first admin you created).
-- To hand the role to someone else later, run in the SQL editor:
--   begin;
--   update public.profiles set is_super_admin = false where is_super_admin;
--   update public.profiles set is_super_admin = true, role = 'admin', status = 'approved'
--     where email = 'new-super-admin@example.com';
--   commit;
update public.profiles
set is_super_admin = true
where id = (
  select id from public.profiles
  where role = 'admin' and status = 'approved'
  order by created_at
  limit 1
);
