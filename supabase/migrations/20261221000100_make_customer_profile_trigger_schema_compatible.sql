-- Keep signup profile creation compatible with both historical profile schemas.
-- The initial setup used "name"; a later migration used "full_name".
-- Detect the installed column instead of assuming one schema version.
create or replace function public.handle_new_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'full_name'
  ) then
    execute
      'insert into public.profiles (id, full_name, email, role)
       values ($1, $2, $3, $4)
       on conflict (id) do nothing'
      using new.id,
            coalesce(new.raw_user_meta_data ->> 'full_name', ''),
            new.email,
            'CUSTOMER';
  elsif exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'name'
  ) then
    execute
      'insert into public.profiles (id, name, email, role)
       values ($1, $2, $3, $4)
       on conflict (id) do nothing'
      using new.id,
            coalesce(new.raw_user_meta_data ->> 'full_name', ''),
            new.email,
            'CUSTOMER';
  else
    raise exception 'public.profiles must contain either name or full_name';
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_customer_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_customer_profile();
