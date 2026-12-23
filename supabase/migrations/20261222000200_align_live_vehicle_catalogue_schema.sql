-- Align the live legacy cars table with the current EV CHINA catalogue API.
-- Existing stock is never auto-verified or published by this migration.
alter table public.cars
  add column if not exists stock_reference text,
  add column if not exists trim text,
  add column if not exists mileage_km integer not null default 0,
  add column if not exists charging_spec text,
  add column if not exists drive_configuration text,
  add column if not exists transmission text,
  add column if not exists exterior_colour text,
  add column if not exists interior_colour text,
  add column if not exists body_type text,
  add column if not exists currency text,
  add column if not exists export_price numeric,
  add column if not exists is_verified boolean not null default false,
  add column if not exists verified_at timestamptz,
  add column if not exists supplier_id uuid,
  add column if not exists photo_url text;

-- Preserve legacy image URLs while allowing structured image metadata.
alter table public.cars
  alter column images type jsonb
  using case
    when images is null then '[]'::jsonb
    else to_jsonb(images)
  end;
alter table public.cars alter column images set default '[]'::jsonb;

-- Backfill only factual legacy fields. No listing is promoted to verified.
update public.cars
set
  stock_reference = coalesce(stock_reference, 'EV-' || upper(left(replace(id::text, '-', ''), 10))),
  body_type = coalesce(body_type, 'EV'),
  currency = coalesce(currency, case when price_kes is not null then 'KES' else 'USD' end),
  export_price = coalesce(export_price, case when price_kes is not null then price_kes else price_usd end),
  availability = case
    when upper(coalesce(availability, '')) in ('IN STOCK', 'AVAILABLE') and in_stock is true then 'AVAILABLE'
    when upper(coalesce(availability, '')) in ('ARCHIVED', 'SOLD', 'UNAVAILABLE') then upper(availability)
    else 'PENDING_VERIFICATION'
  end,
  is_active = coalesce(is_active, true),
  photo_url = coalesce(photo_url, photos[1])
where true;

alter table public.cars
  alter column availability set default 'PENDING_VERIFICATION';

create unique index if not exists cars_stock_reference_unique
  on public.cars(stock_reference)
  where stock_reference is not null;
create index if not exists cars_public_catalogue_idx
  on public.cars(is_active, is_verified, availability, created_at desc);
