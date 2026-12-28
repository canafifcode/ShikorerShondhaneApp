-- Members' own photos, from their account page, without waiting for an admin.
--
-- An approved member uploads to their own folder, <user_id>/profile/<file>, then calls
-- set_my_photo(). If their account is linked to their entry in the tree, the photo goes
-- straight onto that entry. If not, it waits on their profile and moves onto their entry
-- as soon as an admin links the account (any way of linking: the trigger below does it).
--
-- Family members can see these photos because they are in use in the tree: the storage
-- read rule now allows any file a tree entry points at.

alter table public.profiles add column photo_path text;

alter table public.profiles
  add constraint profiles_photo_own_folder check (
    photo_path is null or (
      split_part(photo_path, '/', 1) = id::text
      and split_part(photo_path, '/', 2) = 'profile'
      and split_part(photo_path, '/', 3) <> ''
      and split_part(photo_path, '/', 4) = ''
    )
  );

-- When an account is linked to a person, a photo waiting on the profile goes onto the person.
create function public.move_profile_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.person_id is not null and new.photo_path is not null then
    update public.persons set photo_path = new.photo_path where id = new.person_id;
    new.photo_path := null;
  end if;
  return new;
end;
$$;

-- Runs after profiles_guard_update (triggers run in name order), so only admins link accounts.
create trigger profiles_move_photo before update of person_id, photo_path on public.profiles
  for each row execute function public.move_profile_photo();

-- Use the photo just uploaded to your own profile folder, or none (null).
-- Returns the photo it replaced, so the app can remove it if it was the member's own file.
create function public.set_my_photo(path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me  public.profiles;
  old text;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found or me.status <> 'approved' then
    raise exception 'Only approved members can change their photo here';
  end if;
  if path is not null and not (
       split_part(path, '/', 1) = me.id::text
       and split_part(path, '/', 2) = 'profile'
       and split_part(path, '/', 3) <> ''
       and split_part(path, '/', 4) = '') then
    raise exception 'That photo is not in your own folder';
  end if;
  if path is not null and not exists (
       select 1 from storage.objects o where o.bucket_id = 'media' and o.name = path) then
    raise exception 'That photo has not been uploaded';
  end if;

  if me.person_id is not null then
    select p.photo_path into old from public.persons p where p.id = me.person_id;
    update public.persons set photo_path = path where id = me.person_id;
  else
    old := me.photo_path;
    update public.profiles set photo_path = path where id = me.id;
  end if;
  return old;
end;
$$;
revoke execute on function public.set_my_photo(text) from public, anon;
grant execute on function public.set_my_photo(text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage

-- How many files are in one of the signed-in account's own folders (see 0009 for why a function).
create function public.my_folder_file_count(folder text) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'media' and o.name like auth.uid()::text || '/' || folder || '/%'
$$;
revoke execute on function public.my_folder_file_count(text) from public, anon;
grant execute on function public.my_folder_file_count(text) to authenticated;

-- As in 0009, plus <user_id>/profile/ for approved members (at most 3 files there at a time).
drop policy "members upload to own folder" on storage.objects;
create policy "members upload to own folder" on storage.objects for insert
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 2
    and (
      (
        public.is_approved_member()
        and (
          (storage.foldername(name))[2] = 'suggestions'
          or ((storage.foldername(name))[2] = 'profile' and public.my_folder_file_count('profile') < 3)
          or exists (
            select 1 from public.events e
            where e.id::text = (storage.foldername(name))[2]
              and e.status <> 'upcoming'
              and e.uploads_open
          )
        )
      )
      or (
        (storage.foldername(name))[2] = 'join'
        and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'pending')
        and public.my_folder_file_count('join') < 3
      )
    )
  );

drop function public.my_join_file_count();

-- As in 0001, plus any file a tree entry uses as its photo (members' own photos live in their folder).
drop policy "read approved, own, or admin files" on storage.objects;
create policy "read approved, own, or admin files" on storage.objects for select
  using (
    bucket_id = 'media' and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
      or (public.is_approved_member() and (
            (storage.foldername(name))[1] = 'admin'
            or exists (select 1 from public.media m
                       where m.storage_path = objects.name and m.status = 'approved')
            or exists (select 1 from public.persons p where p.photo_path = objects.name)
          ))
    )
  );

-- As in 0008, and members can't remove a photo that a tree entry or their profile is using
-- (change or remove it from the account page instead).
drop policy "delete own or admin files" on storage.objects;
create policy "delete own or admin files" on storage.objects for delete
  using (
    bucket_id = 'media' and (
      public.is_admin()
      or (
        (storage.foldername(name))[1] = auth.uid()::text
        and not exists (
          select 1 from public.media m
          where m.storage_path = objects.name and m.status <> 'pending'
        )
        and not exists (select 1 from public.persons p where p.photo_path = objects.name)
        and not exists (select 1 from public.profiles pr where pr.photo_path = objects.name)
      )
    )
  );
