-- Picnic memories: members share photos and videos on each event's page; admins approve them.
--
-- Tightens what members may put in (and take out of) storage:
--   <user_id>/<event_id>/<file>     only while that event takes uploads
--   <user_id>/suggestions/<file>    photos sent with a suggestion (0006)
-- and adds event_memories(), which lists an event's approved photos and videos with the
-- name of whoever shared them (profiles are otherwise private to their owner and the admins).

-- ─────────────────────────────────────────────────────────────
-- Captions stay short.
alter table public.media
  add constraint media_caption_length check (caption is null or char_length(caption) <= 500) not valid;

-- A member's upload must sit in their own folder for that same event.
drop policy "members upload as pending" on public.media;
create policy "members upload as pending" on public.media for insert
  with check (
    public.is_approved_member()
    and uploader_id = auth.uid()
    and status = 'pending'
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and split_part(storage_path, '/', 2) = event_id::text
    and split_part(storage_path, '/', 3) <> ''
    and split_part(storage_path, '/', 4) = ''
    and exists (
      select 1 from public.events e
      where e.id = media.event_id
        and e.status <> 'upcoming'
        and e.uploads_open
    )
  );

-- ─────────────────────────────────────────────────────────────
-- Storage

drop policy "members upload to own folder" on storage.objects;
create policy "members upload to own folder" on storage.objects for insert
  with check (
    bucket_id = 'media'
    and public.is_approved_member()
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 2
    and (
      (storage.foldername(name))[2] = 'suggestions'
      or exists (
        select 1 from public.events e
        where e.id::text = (storage.foldername(name))[2]
          and e.status <> 'upcoming'
          and e.uploads_open
      )
    )
  );

-- Members may remove their own files, but not one an admin has already approved or rejected
-- (that would leave a broken photo in the gallery). Admins can remove anything.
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
      )
    )
  );

-- ─────────────────────────────────────────────────────────────
-- An event's approved photos and videos, newest first, for approved members only.
create function public.event_memories(target uuid, lim int default 48, skip int default 0)
returns table (
  id           uuid,
  type         public.media_type,
  storage_path text,
  caption      text,
  created_at   timestamptz,
  shared_by    text,
  total        bigint
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.type, m.storage_path, m.caption, m.created_at,
         nullif(trim(p.full_name), ''),
         count(*) over ()
  from public.media m
  left join public.profiles p on p.id = m.uploader_id
  where m.event_id = target
    and m.status = 'approved'
    and public.is_approved_member()
  order by m.created_at desc, m.id
  limit greatest(least(lim, 200), 1) offset greatest(skip, 0);
$$;

revoke all on function public.event_memories(uuid, int, int) from public, anon;
grant execute on function public.event_memories(uuid, int, int) to authenticated;
