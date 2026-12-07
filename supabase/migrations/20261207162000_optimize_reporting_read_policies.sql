-- Make brand-scoped read policies request-scoped for heavy reporting views.
-- Semantics: active member of own brand OR active super-admin.
-- Pending users are denied, matching the app's active-member authorization model.
drop policy if exists inventory_items_read_same_brand on public.inventory_items;
create policy inventory_items_read_same_brand on public.inventory_items
for select to authenticated
using (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()));

drop policy if exists inventory_purchase_log_read_same_brand on public.inventory_purchase_log;
create policy inventory_purchase_log_read_same_brand on public.inventory_purchase_log
for select to authenticated
using (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()));

drop policy if exists inventory_recipe_components_read_same_brand on public.inventory_recipe_components;
create policy inventory_recipe_components_read_same_brand on public.inventory_recipe_components
for select to authenticated
using (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()));

drop policy if exists offline_purchase_history_read_same_brand on public.offline_purchase_history;
create policy offline_purchase_history_read_same_brand on public.offline_purchase_history
for select to authenticated
using (
  (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()))
  and (coalesce(raw_data ->> 'canonical_source_type','') <> 'majoo')
);

drop policy if exists products_read_same_brand on public.products;
create policy products_read_same_brand on public.products
for select to authenticated
using (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()));

drop policy if exists sales_read_same_brand on public.sales;
create policy sales_read_same_brand on public.sales
for select to authenticated
using (((brand_id = (select private.my_brand_id())) and (select private.is_active_member())) or (select private.is_super_admin()));
