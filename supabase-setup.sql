create extension if not exists pgcrypto;
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, name text not null default '', email text, role text not null default 'CUSTOMER' check (role in ('CUSTOMER','STAFF','ADMIN')), created_at timestamptz not null default now());
create table if not exists public.cars (id uuid primary key default gen_random_uuid(), make text not null, model text not null, year int not null, price_kes numeric not null, price_usd numeric, range_km int, battery_kwh numeric, availability text not null default 'In Stock', location text, specs jsonb not null default '{}'::jsonb, photo_url text, is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.enquiries (id uuid primary key default gen_random_uuid(), name text not null, email text not null, country text, vehicle text, budget text, notes text, status text not null default 'NEW', created_at timestamptz not null default now());
create table if not exists public.messages (id uuid primary key default gen_random_uuid(), name text, email text, subject text, message text not null, created_at timestamptz not null default now());
alter table public.profiles enable row level security; alter table public.cars enable row level security; alter table public.enquiries enable row level security; alter table public.messages enable row level security;
drop policy if exists cars_public_read on public.cars; create policy cars_public_read on public.cars for select using (is_active = true or exists (select 1 from public.profiles p where p.id=auth.uid() and p.role in ('ADMIN','STAFF')));
drop policy if exists enquiries_public_insert on public.enquiries; create policy enquiries_public_insert on public.enquiries for insert with check (true);
drop policy if exists messages_public_insert on public.messages; create policy messages_public_insert on public.messages for insert with check (true);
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


-- Real vehicle catalogue fields. Existing sample/demo stock is not inserted by this setup.
alter table public.cars alter column price_kes drop not null;
alter table public.cars add column if not exists stock_reference text;
alter table public.cars add column if not exists supplier_id uuid;
alter table public.cars add column if not exists trim text;
alter table public.cars add column if not exists condition text not null default 'NEW' check (condition in ('NEW','USED'));
alter table public.cars add column if not exists mileage_km integer not null default 0;
alter table public.cars add column if not exists charging_spec text;
alter table public.cars add column if not exists drive_configuration text;
alter table public.cars add column if not exists transmission text;
alter table public.cars add column if not exists exterior_colour text;
alter table public.cars add column if not exists interior_colour text;
alter table public.cars add column if not exists vin text;
alter table public.cars add column if not exists description text not null default '';
alter table public.cars add column if not exists body_type text not null default 'SUV';
alter table public.cars add column if not exists currency text not null default 'USD';
alter table public.cars add column if not exists export_price numeric;
alter table public.cars add column if not exists is_verified boolean not null default false;
alter table public.cars add column if not exists verified_at timestamptz;
alter table public.cars add column if not exists images jsonb not null default '[]'::jsonb;
create unique index if not exists cars_stock_reference_unique on public.cars(stock_reference) where stock_reference is not null;

drop policy if exists cars_public_read on public.cars;
create policy cars_public_read on public.cars for select
  using (
    (is_active = true and is_verified = true and availability = 'AVAILABLE')
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('ADMIN','SUPER_ADMIN','STAFF','INVENTORY_MANAGER','SALES_MANAGER')
        and p.is_active = true
    )
  );


-- Supplier directory used by inventory and staff operations.
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null default 'China',
  contact_name text,
  email text,
  phone text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.suppliers enable row level security;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'cars_supplier_id_fkey'
      and conrelid = 'public.cars'::regclass
  ) then
    alter table public.cars add constraint cars_supplier_id_fkey
      foreign key (supplier_id) references public.suppliers(id) on delete set null;
  end if;
end $$;


alter table public.enquiries add column if not exists city_or_port text;
alter table public.enquiries add column if not exists quantity integer not null default 1 check (quantity between 1 and 100);
alter table public.enquiries add column if not exists vehicle_id uuid references public.cars(id) on delete set null;
alter table public.enquiries alter column status set default 'RECEIVED';
create index if not exists enquiries_user_created_idx on public.enquiries(user_id, created_at desc);


-- Forms write through authenticated server routes only; block direct anonymous table inserts.
drop policy if exists enquiries_public_insert on public.enquiries;
drop policy if exists messages_public_insert on public.messages;
