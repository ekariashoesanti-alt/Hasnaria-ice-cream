-- Owner dashboard reads this aggregate view directly through the authenticated Supabase client.
-- Keep the grant read-only; no underlying transaction data is modified.
grant select on table public.owner_cashflow_monthly_v2 to authenticated;
