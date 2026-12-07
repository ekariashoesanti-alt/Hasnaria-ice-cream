-- Optimize the Finance monthly cache SELECT policy.
-- Keep the exact active-member / same-brand OR active-super-admin boundary,
-- and the finance.read capability check, while evaluating request-scoped
-- authorization helpers once per statement instead of once per cache row.
drop policy if exists finance_purchase_monthly_cache_select on public.finance_purchase_monthly_cache;

create policy finance_purchase_monthly_cache_select
on public.finance_purchase_monthly_cache
for select
to authenticated
using (
  (
    (
      brand_id = (select private.my_brand_id())
      and (select private.is_active_member())
    )
    or (select private.is_super_admin())
  )
  and (select private.has_capability('finance.read'))
);
