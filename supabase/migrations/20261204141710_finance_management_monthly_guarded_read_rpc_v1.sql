-- Keep owner finance management reads scoped to the active user's brand and finance-read capability.
-- The private SECURITY DEFINER core can read the owner cashflow view; the public RPC remains SECURITY INVOKER.
CREATE OR REPLACE FUNCTION private.get_owner_finance_management_monthly_v1(p_brand uuid)
RETURNS SETOF public.ui_management_monthly_purchase_basis_v1
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.*
  FROM public.ui_management_monthly_purchase_basis_v1 v
  WHERE v.brand_id = p_brand
    AND private.same_brand(p_brand)
    AND private.has_capability('finance.read')
  ORDER BY v.month DESC
$$;
REVOKE EXECUTE ON FUNCTION private.get_owner_finance_management_monthly_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.get_owner_finance_management_monthly_v1(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_owner_finance_management_monthly_v1(p_brand uuid)
RETURNS SETOF public.ui_management_monthly_purchase_basis_v1
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT * FROM private.get_owner_finance_management_monthly_v1(p_brand)
$$;
REVOKE EXECUTE ON FUNCTION public.get_owner_finance_management_monthly_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_finance_management_monthly_v1(uuid) TO authenticated, service_role;
