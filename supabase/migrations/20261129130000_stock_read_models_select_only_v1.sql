-- Keep stock reconciliation read models strictly read-only for application roles.
-- Views are security_invoker; callers still need underlying RLS policies.
do $$
declare
  v_name text;
begin
  foreach v_name in array array[
    'ui_stock_sales_link_audit_v1',
    'ui_stock_recipe_review_v1',
    'ui_stock_recipe_component_impact_v1',
    'ui_stock_recipe_combined_impact_v1'
  ] loop
    execute format('revoke all privileges on table public.%I from public, anon, authenticated, service_role',v_name);
    execute format('grant select on table public.%I to authenticated, service_role',v_name);
  end loop;
end;
$$;

comment on view public.ui_stock_sales_link_audit_v1 is
  'Read-only sales-to-stock bridge audit. Application roles receive SELECT only.';
comment on view public.ui_stock_recipe_review_v1 is
  'Read-only product recipe queue. Application roles receive SELECT only.';
comment on view public.ui_stock_recipe_component_impact_v1 is
  'Read-only component impact scenario. Application roles receive SELECT only.';
comment on view public.ui_stock_recipe_combined_impact_v1 is
  'Read-only combined stock scenario. Application roles receive SELECT only.';
