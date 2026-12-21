-- Remove broad public access to private customer and enquiry data.
-- Public catalogue reads are limited to active vehicles.
drop policy if exists "Anyone can read cars" on public.cars;
drop policy if exists "Public read active cars" on public.cars;
create policy "Public read active cars" on public.cars
  for select to anon, authenticated
  using (is_active = true);

-- Enquiries are created only through the validated server API, which uses the
-- server-side secret key. Do not expose enquiry rows or unrestricted inserts.
drop policy if exists "Anyone can create enquiry" on public.enquiries;
drop policy if exists "Public insert enquiries" on public.enquiries;
drop policy if exists "Anyone can read enquiries" on public.enquiries;

-- Customers may read only their own profile. Profile creation is handled by
-- the trusted auth.users trigger; clients cannot self-assign roles.
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);
