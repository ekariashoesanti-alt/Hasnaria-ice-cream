-- Allow the authenticated Owner wrapper to invoke the private purchase reconciliation routine.
-- The routine remains SECURITY DEFINER and validates same_brand plus settings.manage/purchasing-import capability internally.
GRANT EXECUTE ON FUNCTION private.reconcile_purchase_classification_v2(uuid, date, date) TO authenticated, service_role;
