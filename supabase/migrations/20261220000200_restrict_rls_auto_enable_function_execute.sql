-- This is an event-trigger function, not a public RPC endpoint.
-- Event triggers continue to execute it as the owning database role.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
