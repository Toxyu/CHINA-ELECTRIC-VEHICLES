create extension if not exists pgcrypto;
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, name text not null default '', email text, role text not null default 'CUSTOMER' check (role in ('CUSTOMER','STAFF','ADMIN')), created_at timestamptz not null default now());
create table if not exists public.cars (id uuid primary key default gen_random_uuid(), make text not null, model text not null, year int not null, price_kes numeric not null, price_usd numeric, range_km int, battery_kwh numeric, availability text not null default 'In Stock', location text, specs jsonb not null default '{}'::jsonb, photo_url text, is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.enquiries (id uuid primary key default gen_random_uuid(), name text not null, email text not null, country text, vehicle text, budget text, notes text, status text not null default 'NEW', created_at timestamptz not null default now());
create table if not exists public.messages (id uuid primary key default gen_random_uuid(), name text, email text, subject text, message text not null, created_at timestamptz not null default now());
alter table public.profiles enable row level security; alter table public.cars enable row level security; alter table public.enquiries enable row level security; alter table public.messages enable row level security;
drop policy if exists cars_public_read on public.cars; create policy cars_public_read on public.cars for select using (is_active = true or exists (select 1 from public.profiles p where p.id=auth.uid() and p.role in ('ADMIN','STAFF')));
drop policy if exists enquiries_public_insert on public.enquiries; create policy enquiries_public_insert on public.enquiries for insert with check (true);
drop policy if exists messages_public_insert on public.messages; create policy messages_public_insert on public.messages for insert with check (true);
insert into public.cars (make,model,year,price_kes,price_usd,range_km,battery_kwh,availability,location,specs) select * from (values ('BYD','Dolphin',2025,2100000,14500,405,60.4,'In Stock','Nairobi','{"drive":"FWD","charging":"DC fast charge"}'::jsonb),('BYD','Atto 3',2025,2500000,17200,480,60.5,'In Transit','Mombasa','{"drive":"FWD","charging":"DC fast charge"}'::jsonb),('Neta','V',2025,1800000,12400,401,40.7,'Pre-Order','Nairobi','{"drive":"FWD","charging":"AC/DC"}'::jsonb)) v(make,model,year,price_kes,price_usd,range_km,battery_kwh,availability,location,specs) where not exists (select 1 from public.cars);
insert into storage.buckets (id,name,public) values ('car-photos','car-photos',true) on conflict (id) do nothing;


-- Customer account support: owner-linked enquiries, saved vehicles and notifications.
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists email_verified_at timestamptz;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (
  role in ('CUSTOMER','STAFF','ADMIN','SUPER_ADMIN','INVENTORY_MANAGER','SALES_MANAGER','FINANCE_OFFICER','LOGISTICS_MANAGER')
);

alter table public.enquiries add column if not exists user_id uuid references auth.users(id) on delete set null;

create table if not exists public.saved_vehicles (
  user_id uuid not null references auth.users(id) on delete cascade,
  car_id uuid not null references public.cars(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, car_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table public.saved_vehicles enable row level security;
alter table public.notifications enable row level security;

drop policy if exists saved_vehicles_read_own on public.saved_vehicles;
create policy saved_vehicles_read_own on public.saved_vehicles
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists saved_vehicles_insert_own on public.saved_vehicles;
create policy saved_vehicles_insert_own on public.saved_vehicles
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists saved_vehicles_delete_own on public.saved_vehicles;
create policy saved_vehicles_delete_own on public.saved_vehicles
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Create a basic customer profile at signup. Never copy a user-editable role claim.
create or replace function public.handle_new_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role)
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
