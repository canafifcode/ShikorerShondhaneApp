-- Family members can like the photos and videos from a picnic.
--
-- One row per member per photo. Members never touch the table directly: toggle_like()
-- adds or removes their own like, and event_memories() now also returns how many likes
-- each photo has and whether the member viewing has liked it.

create table public.media_likes (
  media_id    uuid not null references public.media (id) on delete cascade,
  profile_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (media_id, profile_id)
);
create index media_likes_profile on public.media_likes (profile_id);

-- No policies: only the functions below (security definer) read or write it.
alter table public.media_likes enable row level security;

-- Likes or unlikes an approved photo or video for the member calling it.
create function public.toggle_like(target uuid)
returns table (liked boolean, likes bigint)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_approved_member() then
    raise exception 'Only family members can like photos';
  end if;
  if not exists (select 1 from public.media m where m.id = target and m.status = 'approved') then
    raise exception 'This photo or video is not available';
  end if;

  delete from public.media_likes l where l.media_id = target and l.profile_id = me;
  if found then
    liked := false;
  else
    insert into public.media_likes (media_id, profile_id) values (target, me);
    liked := true;
  end if;
  select count(*) into likes from public.media_likes l where l.media_id = target;
  return next;
end;
$$;

revoke all on function public.toggle_like(uuid) from public, anon;
grant execute on function public.toggle_like(uuid) to authenticated;

-- event_memories() from 0008, now with likes. Its result changes shape, so it's replaced.
drop function public.event_memories(uuid, int, int);
create function public.event_memories(target uuid, lim int default 48, skip int default 0)
returns table (
  id           uuid,
  type         public.media_type,
  storage_path text,
  caption      text,
  created_at   timestamptz,
  shared_by    text,
  total        bigint,
  likes        bigint,
  liked        boolean
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.type, m.storage_path, m.caption, m.created_at,
         nullif(trim(p.full_name), ''),
         count(*) over (),
         (select count(*) from public.media_likes l where l.media_id = m.id),
         exists (select 1 from public.media_likes l where l.media_id = m.id and l.profile_id = auth.uid())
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
