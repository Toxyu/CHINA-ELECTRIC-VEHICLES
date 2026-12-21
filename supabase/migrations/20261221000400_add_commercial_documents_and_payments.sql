-- Commercial documents and payment ledger for EV CHINA.
-- Browser roles receive no direct access; all reads/writes go through authenticated server routes.
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique,
  customer_id uuid not null references auth.users(id) on delete restrict,
  enquiry_id uuid references public.enquiries(id) on delete set null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  line_items jsonb not null check (jsonb_typeof(line_items) = 'array' and jsonb_array_length(line_items) > 0),
  subtotal numeric(14,2) not null check (subtotal >= 0),
  tax numeric(14,2) not null default 0 check (tax >= 0),
  shipping numeric(14,2) not null default 0 check (shipping >= 0),
  total numeric(14,2) not null check (total >= 0),
  status text not null default 'ISSUED' check (status in ('DRAFT','ISSUED','ACCEPTED','REJECTED','EXPIRED','CONVERTED')),
  valid_until date,
  terms text not null default '',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  quote_id uuid references public.quotes(id) on delete set null,
  customer_id uuid not null references auth.users(id) on delete restrict,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  line_items jsonb not null check (jsonb_typeof(line_items) = 'array' and jsonb_array_length(line_items) > 0),
  subtotal numeric(14,2) not null check (subtotal >= 0),
  tax numeric(14,2) not null default 0 check (tax >= 0),
  shipping numeric(14,2) not null default 0 check (shipping >= 0),
  total numeric(14,2) not null check (total > 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0 and amount_paid <= total),
  status text not null default 'ISSUED' check (status in ('DRAFT','ISSUED','PARTIALLY_PAID','PAID','VOID','OVERDUE')),
  due_date date,
  issued_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider text not null check (provider in ('FLUTTERWAVE')),
  tx_ref text not null unique,
  provider_transaction_id text unique,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'PENDING' check (status in ('PENDING','SUCCESSFUL','FAILED','CANCELLED')),
  checkout_url text,
  verified_at timestamptz,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quotes_customer_created_idx on public.quotes(customer_id, created_at desc);
create index if not exists invoices_customer_created_idx on public.invoices(customer_id, created_at desc);
create unique index if not exists invoices_one_per_quote_idx on public.invoices(quote_id) where quote_id is not null;
create index if not exists payments_invoice_created_idx on public.payment_transactions(invoice_id, created_at desc);
create index if not exists payments_customer_created_idx on public.payment_transactions(customer_id, created_at desc);

alter table public.quotes enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_transactions enable row level security;

revoke all on public.quotes, public.invoices, public.payment_transactions from anon, authenticated;
grant all on public.quotes, public.invoices, public.payment_transactions to service_role;

create or replace function public.apply_verified_invoice_payment(p_tx_ref text, p_provider_transaction_id text, p_provider_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  payment_row public.payment_transactions%rowtype;
  invoice_row public.invoices%rowtype;
  next_paid numeric(14,2);
begin
  select * into payment_row
  from public.payment_transactions
  where tx_ref = p_tx_ref
  for update;

  if not found then
    raise exception 'Payment reference not found';
  end if;

  if payment_row.status = 'SUCCESSFUL' then
    return jsonb_build_object('status','already_processed','invoice_id',payment_row.invoice_id);
  end if;

  if payment_row.status <> 'PENDING' then
    raise exception 'Payment is not pending';
  end if;

  select * into invoice_row
  from public.invoices
  where id = payment_row.invoice_id
  for update;

  if not found or invoice_row.status in ('VOID','PAID') then
    raise exception 'Invoice cannot accept this payment';
  end if;

  next_paid := invoice_row.amount_paid + payment_row.amount;
  if next_paid > invoice_row.total then
    raise exception 'Payment would exceed invoice balance';
  end if;

  update public.payment_transactions
  set status = 'SUCCESSFUL',
      provider_transaction_id = p_provider_transaction_id,
      verified_at = now(),
      provider_payload = coalesce(p_provider_payload, '{}'::jsonb),
      updated_at = now()
  where id = payment_row.id;

  update public.invoices
  set amount_paid = next_paid,
      status = case when next_paid = total then 'PAID' else 'PARTIALLY_PAID' end,
      updated_at = now()
  where id = invoice_row.id;

  return jsonb_build_object('status','processed','invoice_id',invoice_row.id,'amount_paid',next_paid);
end;
$$;

revoke all on function public.apply_verified_invoice_payment(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_verified_invoice_payment(text,text,jsonb) to service_role;
