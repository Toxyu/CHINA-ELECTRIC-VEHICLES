# EV CHINA commercial documents and payments

## Customer and staff access

- Customer authentication remains Supabase Auth with cookie-backed sessions managed by `proxy.ts`.
- Staff authorization is resolved from the authenticated user's `profiles.role` row, never from user-editable metadata.
- Customers can read only quotations and invoices whose `customer_id` matches their authenticated account ID.
- Staff quote and invoice creation requires a staff/finance role.
- Commercial document tables have RLS enabled and no browser-role policies. Server routes use the server-only Supabase secret after role and ownership checks.

## Quotations and invoices

- Staff quotation desk: `/admin/quotes`.
- A customer must already have a registered profile. Staff can issue a quotation by customer email.
- Customer portal: `/account`. Customers can download quotation PDFs and accept or reject an issued quote.
- Finance can issue one invoice from an accepted quote. A unique database index prevents duplicate invoices for the same quote.
- Customer invoices are downloadable at `/api/documents/invoices/{id}/pdf`; quote PDFs at `/api/documents/quotes/{id}/pdf`.
- PDF generation is server-side. Access is checked against the authenticated customer or staff role.

## Flutterwave setup

1. Create and verify a Kenyan Flutterwave merchant account and complete provider KYC/approval.
2. Add `FLW_SECRET_KEY` directly in Vercel for the environments where checkout should run. Never commit it or expose it through a `NEXT_PUBLIC_` variable.
3. In Flutterwave Dashboard > Settings > Webhooks, set the webhook URL to `https://YOUR_PRODUCTION_DOMAIN/api/payments/flutterwave/webhook`.
4. Set a strong random webhook secret hash in Flutterwave and add the exact same value to Vercel as `FLW_WEBHOOK_SECRET_HASH`.
5. Enable the payment methods approved for the merchant account (for example cards and M-Pesa where available).
6. Test in Flutterwave test mode before adding live keys. After approval, deploy the production environment and run an authorized low-value live transaction before announcing payment availability.

The quotation currency selector is restricted to KES, USD, GBP, EUR, and CAD, which are supported card currencies for the Kenyan Flutterwave account configuration. M-Pesa is only available for KES; the provider checkout displays only methods enabled and applicable to the selected currency.\n\nThe payment API creates a hosted checkout from the server. The customer browser never receives the Flutterwave secret. The webhook checks the `verif-hash` header and independently calls Flutterwave's transaction verification endpoint. Only a successful transaction with the expected reference, currency, exact amount, and provider ID is recorded. Invoice balances are updated through a locked, idempotent database function; browser redirects never mark an invoice paid.

## Environment variables

- `SUPABASE_SECRET_KEY`: required for server-side document and payment ledger operations.
- `FLW_SECRET_KEY`: required to create and verify hosted payments.
- `FLW_WEBHOOK_SECRET_HASH`: required to authenticate incoming webhooks.
- `APP_URL`: optional application URL for email links. Checkout return URLs use the current request origin.

## Operating limits

- A payment provider account must be approved before live payments can be accepted.
- Payment availability, settlement currencies, fees, and enabled methods depend on the merchant account and country configuration.
- Do not mark payments successful manually. Use provider verification.
- Tax, import duties, shipping, customs charges, and invoice legal fields must be confirmed by EV CHINA finance before issuing binding documents.
