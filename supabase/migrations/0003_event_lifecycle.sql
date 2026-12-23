-- Event lifecycle, controlled by admins from the admin panel.
--   upcoming → ongoing (admin starts it) → ended (admin ends it)
-- Members can upload while an event is ongoing or ended, as long as uploads_open is true.

create type public.event_status as enum ('upcoming', 'ongoing', 'ended');

alter table public.events
  add column status       public.event_status not null default 'upcoming',
  add column uploads_open boolean not null default true,
  add column started_at   timestamptz,
  add column ended_at     timestamptz;

drop policy "members upload as pending" on public.media;
create policy "members upload as pending" on public.media for insert
  with check (
    public.is_approved_member()
    and uploader_id = auth.uid()
    and status = 'pending'
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and exists (
      select 1 from public.events e
      where e.id = media.event_id
        and e.status <> 'upcoming'
        and e.uploads_open
    )
  );

-- A parent_of link must not make someone their own ancestor.
create function public.check_no_parent_cycle() returns trigger
language plpgsql as $$
begin
  if new.type = 'parent_of' and exists (
    select 1 from public.get_ancestors(new.person_a) a where a.person_id = new.person_b
  ) then
    raise exception 'This link would make someone their own ancestor';
  end if;
  return new;
end;
$$;

create trigger relationships_no_cycle
  before insert or update on public.relationships
  for each row execute function public.check_no_parent_cycle();
