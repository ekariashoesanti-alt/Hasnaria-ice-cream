-- Finance RLS performance: resolve caller membership/capabilities once per statement.
-- Authorization semantics remain active-member + same-brand (or active super-admin).
-- Applied and verified on Supabase staging and production on 2026-12-06.

DROP POLICY IF EXISTS accounting_periods_read_same_brand ON public.accounting_periods;
CREATE POLICY accounting_periods_read_same_brand ON public.accounting_periods
FOR SELECT TO authenticated
USING (
  ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
    AND (SELECT private.is_active_member()))
  OR (SELECT private.is_super_admin())
);

DROP POLICY IF EXISTS finance_journal_entries_read_same_brand ON public.finance_journal_entries;
CREATE POLICY finance_journal_entries_read_same_brand ON public.finance_journal_entries
FOR SELECT TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('finance.read'))
);

DROP POLICY IF EXISTS finance_journal_lines_read_same_brand ON public.finance_journal_lines;
CREATE POLICY finance_journal_lines_read_same_brand ON public.finance_journal_lines
FOR SELECT TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('finance.read'))
);

DROP POLICY IF EXISTS finance_adjustments_read_same_brand ON public.finance_adjustments;
CREATE POLICY finance_adjustments_read_same_brand ON public.finance_adjustments
FOR SELECT TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('finance.read'))
);

DROP POLICY IF EXISTS finance_fixed_assets_read_same_brand ON public.finance_fixed_assets;
CREATE POLICY finance_fixed_assets_read_same_brand ON public.finance_fixed_assets
FOR SELECT TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('finance.read'))
);

DROP POLICY IF EXISTS finance_accounts_read_same_brand ON public.finance_accounts;
CREATE POLICY finance_accounts_read_same_brand ON public.finance_accounts
FOR SELECT TO authenticated
USING (
  ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
    AND (SELECT private.is_active_member()))
  OR (SELECT private.is_super_admin())
);

DROP POLICY IF EXISTS finance_accounts_owner_insert ON public.finance_accounts;
CREATE POLICY finance_accounts_owner_insert ON public.finance_accounts
FOR INSERT TO authenticated
WITH CHECK (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('settings.manage'))
);

DROP POLICY IF EXISTS finance_accounts_owner_update ON public.finance_accounts;
CREATE POLICY finance_accounts_owner_update ON public.finance_accounts
FOR UPDATE TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('settings.manage'))
)
WITH CHECK (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('settings.manage'))
);

DROP POLICY IF EXISTS finance_accounts_owner_delete ON public.finance_accounts;
CREATE POLICY finance_accounts_owner_delete ON public.finance_accounts
FOR DELETE TO authenticated
USING (
  (
    ((brand_id IS NOT DISTINCT FROM (SELECT private.my_brand_id()))
      AND (SELECT private.is_active_member()))
    OR (SELECT private.is_super_admin())
  )
  AND (SELECT private.has_capability('settings.manage'))
);
