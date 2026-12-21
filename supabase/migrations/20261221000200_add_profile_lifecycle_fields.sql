-- Add the profile lifecycle fields used by customer administration.
-- Existing rows remain active by default; no customer data is deleted.
alter table public.profiles
  add column if not exists is_active boolean not null default true,
  add column if not exists email_verified_at timestamptz;

create index if not exists enquiries_car_id_idx on public.enquiries (car_id);
