-- A profile photo with sign-up (optional).
--
-- Someone waiting for approval may keep one photo of themselves in their own folder,
--   <user_id>/join/<file>
-- and point their join request at it. When an admin approves them, the app copies the
-- photo in with the tree's photos (admin/people/...) and removes the member's copy.

alter table public.join_requests add column photo_path text;

-- Only a photo in the member's own join folder.
alter table public.join_requests
  add constraint join_requests_photo_own_folder check (
    photo_path is null or (
      split_part(photo_path, '/', 1) = profile_id::text
      and split_part(photo_path, '/', 2) = 'join'
      and split_part(photo_path, '/', 3) <> ''
      and split_part(photo_path, '/', 4) = ''
    )
  );

-- "edit own pending request or admin" (0005) already limits which rows they can change.
grant update (photo_path) on public.join_requests to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage: as in 0008, plus <user_id>/join/ for accounts still waiting for approval,
-- at most 3 files there at a time (a new photo, and the one it replaces).

-- How many files are in the signed-in account's join folder. A function, because a policy on
-- storage.objects can't read storage.objects itself (that would check the policy again, forever).
create function public.my_join_file_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'media' and o.name like auth.uid()::text || '/join/%'
$$;
revoke execute on function public.my_join_file_count() from public, anon;
grant execute on function public.my_join_file_count() to authenticated;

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
        and public.my_join_file_count() < 3
      )
    )
  );
