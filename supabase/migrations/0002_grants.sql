-- Table and function privileges for the Data API roles.
-- Some Supabase projects don't grant these automatically on new tables.
-- Row-level security (0001_init.sql) still decides which rows each user can see or change;
-- these grants only allow the roles to reach the tables at all.

grant usage on schema public to anon, authenticated;

-- Visitors who aren't signed in: read the events list only.
grant select on public.events to anon;

-- Signed-in users.
grant select, update                 on public.profiles      to authenticated;
grant select, insert, update, delete on public.branches      to authenticated;
grant select, insert, update, delete on public.persons       to authenticated;
grant select, insert, update, delete on public.relationships to authenticated;
grant select, insert, update, delete on public.events        to authenticated;
grant select, insert, update, delete on public.media         to authenticated;

-- Helpers used inside the security rules, and the tree queries.
grant execute on function public.is_admin()                  to anon, authenticated;
grant execute on function public.is_approved_member()        to anon, authenticated;
grant execute on function public.get_descendants(uuid, int)  to authenticated;
grant execute on function public.get_ancestors(uuid, int)    to authenticated;
