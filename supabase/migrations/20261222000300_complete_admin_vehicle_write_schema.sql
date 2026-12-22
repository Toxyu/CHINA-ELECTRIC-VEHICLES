-- Complete fields written by the secured admin inventory API.
alter table public.cars
  add column if not exists vin text,
  add column if not exists specs jsonb not null default '{}'::jsonb;
