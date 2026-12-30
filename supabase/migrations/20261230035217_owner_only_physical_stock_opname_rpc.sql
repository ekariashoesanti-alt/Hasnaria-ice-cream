-- Owner-only physical stock opname authorization hardening.
-- Staging-first. Do not apply to production without UAT and explicit approval.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '25s';

DO $preflight$
BEGIN
  IF to_regclass('public.inventory_stock_opname') IS NULL THEN
    RAISE EXCEPTION 'BLOCK: inventory_stock_opname is missing';
  END IF;
  IF (SELECT is_generated FROM information_schema.columns
      WHERE table_schema='public' AND table_name='inventory_stock_opname'
        AND column_name='variance') <> 'ALWAYS' THEN
    RAISE EXCEPTION 'BLOCK: expected generated variance column';
  END IF;
  IF to_regprocedure('private.resolve_physical_stock_opname(uuid,numeric,date,text)') IS NULL
     OR to_regprocedure('public.resolve_physical_stock_opname(uuid,numeric,date,text)') IS NULL THEN
    RAISE EXCEPTION 'BLOCK: expected physical stock opname RPCs are missing';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION private.resolve_physical_stock_opname(
  p_inventory_item_id uuid,
  p_physical_qty numeric,
  p_opname_date date DEFAULT CURRENT_DATE,
  p_reason text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_brand_id uuid;
  v_item public.inventory_items%rowtype;
  v_system_qty numeric;
  v_opname public.inventory_stock_opname%rowtype;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required';
  END IF;
  v_brand_id := private.my_brand_id();
  IF v_brand_id IS NULL OR NOT private.has_role(ARRAY['owner']::text[]) THEN
    RAISE EXCEPTION 'Owner role required for physical stock opname';
  END IF;
  IF p_inventory_item_id IS NULL THEN
    RAISE EXCEPTION 'Inventory item is required';
  END IF;
  IF p_physical_qty IS NULL OR p_physical_qty < 0 THEN
    RAISE EXCEPTION 'Physical quantity must be zero or greater';
  END IF;
  IF p_opname_date IS NULL THEN
    RAISE EXCEPTION 'Opname date is required';
  END IF;
  IF p_opname_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Future-dated stock opname is not allowed';
  END IF;
  IF NULLIF(BTRIM(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Reason is required';
  END IF;

  SELECT * INTO v_item
  FROM public.inventory_items
  WHERE id = p_inventory_item_id AND brand_id = v_brand_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found in active brand';
  END IF;

  SELECT l.ledger_qty INTO v_system_qty
  FROM public.inventory_ledger_balance l
  WHERE l.brand_id = v_brand_id AND l.inventory_item_id = p_inventory_item_id;
  v_system_qty := COALESCE(v_system_qty, 0);

  INSERT INTO public.inventory_stock_opname(
    brand_id, inventory_item_id, opname_date, system_qty, physical_qty, notes, created_by
  ) VALUES (
    v_brand_id, p_inventory_item_id, p_opname_date, v_system_qty, p_physical_qty,
    BTRIM(p_reason), auth.uid()
  ) RETURNING * INTO v_opname;

  PERFORM private.write_audit_log(
    v_brand_id, NULL, 'inventory_stock_opname', v_opname.id,
    'resolve_physical_stock_opname', auth.uid(), NULL, to_jsonb(v_opname),
    BTRIM(p_reason),
    jsonb_build_object(
      'source', 'ui_workflow',
      'inventory_item_id', p_inventory_item_id,
      'system_qty', v_system_qty,
      'physical_qty', p_physical_qty
    )
  );

  RETURN jsonb_build_object(
    'opname_id', v_opname.id,
    'inventory_item_id', v_opname.inventory_item_id,
    'opname_date', v_opname.opname_date,
    'system_qty', v_opname.system_qty,
    'physical_qty', v_opname.physical_qty,
    'variance', v_opname.variance
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.resolve_physical_stock_opname(uuid,numeric,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_physical_stock_opname(uuid,numeric,date,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION private.resolve_physical_stock_opname(uuid,numeric,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.resolve_physical_stock_opname(uuid,numeric,date,text) TO authenticated;

DO $verify$
BEGIN
  IF NOT has_function_privilege('authenticated','public.resolve_physical_stock_opname(uuid,numeric,date,text)','EXECUTE')
     OR has_function_privilege('anon','public.resolve_physical_stock_opname(uuid,numeric,date,text)','EXECUTE') THEN
    RAISE EXCEPTION 'VERIFY FAILED: public RPC ACL';
  END IF;
  IF NOT has_function_privilege('authenticated','private.resolve_physical_stock_opname(uuid,numeric,date,text)','EXECUTE')
     OR has_function_privilege('anon','private.resolve_physical_stock_opname(uuid,numeric,date,text)','EXECUTE') THEN
    RAISE EXCEPTION 'VERIFY FAILED: private RPC ACL';
  END IF;
  IF POSITION('private.has_role(ARRAY[''owner'']' IN
       pg_get_functiondef('private.resolve_physical_stock_opname(uuid,numeric,date,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'VERIFY FAILED: owner-only guard missing';
  END IF;
END
$verify$;
COMMIT;
