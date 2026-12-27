-- Phone numbers for members, and a little more protection for account details.

-- Stored in international form (+8801712345678); the app normalises what people type.
-- NOT VALID: older rows aren't checked, new and changed ones are.
alter table public.profiles drop constraint if exists profiles_phone_format;
alter table public.profiles add constraint profiles_phone_format
  check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$') not valid;

-- Sign-up sends the phone number in the user metadata, next to the name. As in 0006, plus the phone.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := new.raw_user_meta_data -> 'join';
begin
  -- The phone number is checked again here; a malformed one is left out rather than blocking the account.
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    case when new.raw_user_meta_data ->> 'phone' ~ '^\+[1-9][0-9]{7,14}$' then new.raw_user_meta_data ->> 'phone' end
  );

  if jsonb_typeof(j) = 'object' then
    begin
      insert into public.join_requests
        (profile_id, full_name, full_name_bn, gender, birth_date, bio, father_name, mother_name, spouse_names, children, passed_away)
      values (
        new.id,
        coalesce(nullif(btrim(j ->> 'full_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'Unknown'),
        nullif(btrim(j ->> 'full_name_bn'), ''),
        (nullif(j ->> 'gender', ''))::public.gender,
        (nullif(j ->> 'birth_date', ''))::date,
        nullif(btrim(j ->> 'bio'), ''),
        nullif(btrim(j ->> 'father_name'), ''),
        nullif(btrim(j ->> 'mother_name'), ''),
        coalesce(
          (select array_agg(btrim(s)) from jsonb_array_elements_text(
             case when jsonb_typeof(j -> 'spouse_names') = 'array' then j -> 'spouse_names' else '[]' end) s
           where btrim(s) <> ''),
          '{}'),
        coalesce(
          (select jsonb_agg(jsonb_build_object(
                    'name', btrim(c ->> 'name'),
                    'gender', case when c ->> 'gender' in ('male', 'female') then c ->> 'gender' end))
             from jsonb_array_elements(
               case when jsonb_typeof(j -> 'children') = 'array' then j -> 'children' else '[]' end) c
            where jsonb_typeof(c) = 'object' and btrim(coalesce(c ->> 'name', '')) <> ''),
          '[]'),
        -- Only known keys; a date that isn't a date makes the whole request malformed (caught below).
        coalesce(
          (select jsonb_object_agg(k, case when v is null or v = '' then 'null'::jsonb else to_jsonb(v::date::text) end)
             from jsonb_each_text(
               case when jsonb_typeof(j -> 'passed_away') = 'object' then j -> 'passed_away' else '{}' end) e (k, v)
            where k ~ '^(father|mother|spouse_[0-9]+|child_[0-9]+)$'),
          '{}')
      );
    exception when others then
      raise warning 'join request for % was not saved: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

-- Members may change their own name and phone number, but the email shown to admins
-- must stay the one they signed up with (changing the login email goes through Supabase Auth).
create or replace function public.guard_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_admin() and new.email is distinct from old.email then
    raise exception 'The account email can''t be changed here';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_email on public.profiles;
create trigger profiles_guard_email before update on public.profiles
  for each row execute function public.guard_profile_email();
