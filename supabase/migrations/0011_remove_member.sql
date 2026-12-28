-- Lets admins remove a member's account from the Members page.
--
-- Removing deletes the login (auth.users), which also deletes the profile and any
-- join request. The member's place in the family tree, the photos admins approved
-- and the suggestions they made all stay; they just no longer belong to an account.
--
-- Same rules as the other member changes (0004): nobody can remove the super admin
-- or themselves, and only the super admin can remove an admin.

create function public.remove_member(target uuid)
returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  t      public.profiles;
  files  text[];
begin
  if not public.is_admin() then
    raise exception 'Only admins can remove members';
  end if;
  select * into t from public.profiles where id = target;
  if not found then raise exception 'This account no longer exists'; end if;
  if t.is_super_admin then
    raise exception 'The super admin''s account can''t be removed';
  end if;
  if t.id = auth.uid() then
    raise exception 'You can''t remove your own account';
  end if;
  if t.role = 'admin' and not public.is_super_admin() then
    raise exception 'Only the super admin can remove an admin';
  end if;

  -- Files in the member's own folder that nothing else will use once they're gone
  -- (their join photo, profile photo, ...). The website deletes these afterwards
  -- through the Storage API, which is the only way to delete stored files.
  select coalesce(array_agg(o.name), '{}') into files
  from storage.objects o
  where o.bucket_id = 'media'
    and (storage.foldername(o.name))[1] = target::text
    and not exists (select 1 from public.media m where m.storage_path = o.name)
    and not exists (select 1 from public.persons p where p.photo_path = o.name)
    and not exists (select 1 from public.suggestions s where s.photo_path = o.name);

  delete from auth.users where id = target;
  return files;
end;
$$;

revoke execute on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;
