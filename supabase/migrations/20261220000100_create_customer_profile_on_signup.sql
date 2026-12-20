-- Create customer profiles atomically when Supabase Auth creates a user.
-- The function never trusts user metadata for role assignment.
create or replace function public.handle_new_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    'CUSTOMER'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_customer_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_customer_profile();
