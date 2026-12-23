-- Add an immutable authenticated owner to customer enquiries.
-- Guest submissions remain supported with customer_id = NULL.
alter table public.enquiries
  add column if not exists customer_id uuid references auth.users(id) on delete set null;

create index if not exists enquiries_customer_created_idx
  on public.enquiries(customer_id, created_at desc)
  where customer_id is not null;

-- Issue an invoice and convert its accepted quote in one transaction.
-- This prevents duplicate invoices and half-completed quote/invoice transitions.
create or replace function public.issue_invoice_from_accepted_quote(
  p_quote_id uuid,
  p_due_date date,
  p_invoice_number text,
  p_created_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  quote_row public.quotes%rowtype;
  invoice_row public.invoices%rowtype;
begin
  select * into quote_row
  from public.quotes
  where id = p_quote_id
  for update;

  if not found then
    raise exception 'Quotation not found';
  end if;

  select * into invoice_row
  from public.invoices
  where quote_id = quote_row.id
  limit 1;

  if found then
    return to_jsonb(invoice_row);
  end if;

  if quote_row.status <> 'ACCEPTED' then
    raise exception 'Quotation is not accepted';
  end if;

  if quote_row.total <= 0 then
    raise exception 'Quotation total must be greater than zero';
  end if;

  insert into public.invoices (
    invoice_number, quote_id, customer_id, currency, line_items,
    subtotal, tax, shipping, total, status, due_date, created_by
  ) values (
    p_invoice_number, quote_row.id, quote_row.customer_id, quote_row.currency,
    quote_row.line_items, quote_row.subtotal, quote_row.tax, quote_row.shipping,
    quote_row.total, 'ISSUED', p_due_date, p_created_by
  )
  returning * into invoice_row;

  update public.quotes
  set status = 'CONVERTED', updated_at = now()
  where id = quote_row.id;

  return to_jsonb(invoice_row);
end;
$$;

revoke all on function public.issue_invoice_from_accepted_quote(uuid,date,text,uuid)
  from public, anon, authenticated;
grant execute on function public.issue_invoice_from_accepted_quote(uuid,date,text,uuid)
  to service_role;
