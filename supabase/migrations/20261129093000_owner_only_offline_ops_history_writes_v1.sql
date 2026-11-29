-- V1 operational expense workbook imports are Owner-controlled.
-- Keep same-brand read access, but require an active Owner for all mutations.
drop policy if exists offline_ops_history_insert_role on public.offline_ops_history;
drop policy if exists offline_ops_history_update_role on public.offline_ops_history;
drop policy if exists offline_ops_history_delete_role on public.offline_ops_history;

drop policy if exists offline_ops_history_insert_owner on public.offline_ops_history;
drop policy if exists offline_ops_history_update_owner on public.offline_ops_history;
drop policy if exists offline_ops_history_delete_owner on public.offline_ops_history;

create policy offline_ops_history_insert_owner
on public.offline_ops_history
for insert to authenticated
with check ((select private.same_brand(brand_id)) and (select private.is_owner()));

create policy offline_ops_history_update_owner
on public.offline_ops_history
for update to authenticated
using ((select private.same_brand(brand_id)) and (select private.is_owner()))
with check ((select private.same_brand(brand_id)) and (select private.is_owner()));

create policy offline_ops_history_delete_owner
on public.offline_ops_history
for delete to authenticated
using ((select private.same_brand(brand_id)) and (select private.is_owner()));
