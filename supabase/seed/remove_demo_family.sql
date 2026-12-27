-- Removes the demo family (and nothing else).
begin;
update public.profiles set person_id = null where person_id::text like 'd3e00000-0000-4000-8000-%';
delete from public.persons  where id::text like 'd3e00000-0000-4000-8000-%';   -- relationships cascade
delete from public.branches where id::text like 'd3e0b000-0000-4000-8000-%';
commit;
