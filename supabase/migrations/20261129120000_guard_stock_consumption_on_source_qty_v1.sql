-- Hasnaria: source-verified sales quantity gate for inventory and COGS.
-- Existing imported sale-item occurrences are retained but are NOT treated as unit quantities.
-- Only the normalized Detail Transaksi importer may set qty_is_source=true when a real,
-- positive integer Qty field is present. Monthly product reports remain review-only snapshots.

alter table public.sale_items
  add column if not exists qty_is_source boolean not null default false;

comment on column public.sale_items.qty_is_source is
  'True only when qty is an explicit positive integer from the source transaction line. False means qty=1 may represent a product-name occurrence, not units; never use it for COGS or stock consumption. Existing rows default false until source evidence is re-imported.';

-- Only an authenticated Owner may change the provenance marker. It is not a client-
-- asserted privilege bit that Staff or anonymous callers can set to force stock posting.
create or replace function private.guard_sale_item_qty_provenance_v1()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
begin
  if tg_op='INSERT' and new.qty_is_source is true
     and (auth.uid() is null or not private.is_owner()) then
    raise exception 'Owner permission required to attest source Qty';
  end if;
  if tg_op='UPDATE' and new.qty_is_source is distinct from old.qty_is_source
     and (auth.uid() is null or not private.is_owner()) then
    raise exception 'Owner permission required to change source Qty provenance';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_sale_item_qty_provenance_v1()
  from public,anon,authenticated;
drop trigger if exists trg_guard_sale_item_qty_provenance_v1 on public.sale_items;
create trigger trg_guard_sale_item_qty_provenance_v1
  before insert or update of qty_is_source on public.sale_items
  for each row execute function private.guard_sale_item_qty_provenance_v1();
comment on trigger trg_guard_sale_item_qty_provenance_v1 on public.sale_items is
  'Only an authenticated Owner may set or change source Qty provenance; protects stock and COGS eligibility.';

-- Comma-separated product names are occurrence-only; the trigger expands them into raw
-- name rows and deliberately keeps qty_is_source=false.
create or replace function private.normalize_sale_item_list()
returns trigger
language plpgsql
security definer
set search_path = 'pg_catalog','public','private'
as $function$
declare
  names text[];
  skus text[];
  idx integer;
  item text;
  sku text;
begin
  if new.item_name is null or position(',' in new.item_name) = 0 then
    return new;
  end if;

  names := string_to_array(new.item_name, ',');
  if new.external_sku is not null
     and cardinality(string_to_array(new.external_sku, ',')) = cardinality(names) then
    skus := string_to_array(new.external_sku, ',');
  else
    skus := null;
  end if;

  for idx in 1..cardinality(names) loop
    item := btrim(names[idx]);
    if item = '' then
      continue;
    end if;
    sku := case when skus is null then null else nullif(btrim(skus[idx]), '') end;

    insert into public.sale_items
      (sale_id, product_id, item_name, external_sku, qty, qty_is_source, unit_price, unit_cogs)
    values
      (new.sale_id, null, item, sku, 1, false, 0, 0);
  end loop;

  return null;
end;
$function$;

-- Do not compute per-unit COGS for occurrence-only lines. This prevents a later recipe
-- approval from making a fabricated qty=1 look like a verified unit sale.
create or replace function private.set_sale_item_verified_cogs_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_date date;
  v_cogs numeric;
begin
  new.unit_cogs:=0;
  new.unit_cogs_source:='missing';
  new.unit_cogs_confidence:='unknown';
  new.unit_cogs_computed_at:=null;

  if new.product_id is null or new.qty_is_source is not true then
    return new;
  end if;
  select s.sold_at into v_date from public.sales s where s.id=new.sale_id;
  if v_date is null then return new; end if;
  v_cogs:=private.verified_product_cogs_at(new.product_id,v_date);
  if v_cogs is not null and v_cogs>0 then
    new.unit_cogs:=v_cogs;
    new.unit_cogs_source:='verified_recipe_temporal_cost';
    new.unit_cogs_confidence:='verified';
    new.unit_cogs_computed_at:=now();
  end if;
  return new;
end;
$function$;

-- Exactly-once stock consumption is now additionally gated by source-proven quantity.
-- Existing movements are not deleted or rewritten by this migration.
create or replace function private.sync_sale_item_inventory_movement(p_sale_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
 v_item public.sale_items%rowtype;
 v_brand uuid;
 v_sold_at date;
 v_approved date;
 v_total bigint;
 v_verified bigint;
 v_rec record;
 v_existing uuid;
 v_matches bigint;
begin
 select * into v_item from public.sale_items where id=p_sale_item_id;
 if not found or v_item.product_id is null or v_item.qty_is_source is not true then return; end if;
 select s.brand_id,s.sold_at into v_brand,v_sold_at
 from public.sales s where s.id=v_item.sale_id;
 if v_brand is null or v_sold_at is null then return; end if;
 select rv.effective_from into v_approved
 from public.product_recipe_verifications rv
 where rv.brand_id=v_brand and rv.product_id=v_item.product_id
   and rv.status='verified' and rv.effective_from<=v_sold_at;
 if v_approved is null then return; end if;

 select count(*) filter(where active),
        count(*) filter(where active and bom_status='verified')
 into v_total,v_verified
 from public.inventory_recipe_components
 where brand_id=v_brand and product_id=v_item.product_id;
 if v_total=0 or v_verified<>v_total then return; end if;

 for v_rec in
   select r.inventory_item_id,r.qty_per_sale
   from public.inventory_recipe_components r
   where r.brand_id=v_brand and r.product_id=v_item.product_id and r.active
 loop
   if v_rec.qty_per_sale is null or v_rec.qty_per_sale<=0 then
      raise exception 'Non-positive verified ingredient quantity for product %',v_item.product_id;
   end if;
   select count(*),(array_agg(m.id order by m.created_at))[1] into v_matches,v_existing
   from public.inventory_movements m
   where m.brand_id=v_brand and m.reference_type='sale_item'
     and m.reference_id=p_sale_item_id and m.inventory_item_id=v_rec.inventory_item_id
     and m.movement_type='SALE_CONSUMPTION' and m.system_generated;
   if v_matches>1 then
      raise exception 'Duplicate SALE_CONSUMPTION for sale item %, SKU %',
        p_sale_item_id,v_rec.inventory_item_id;
   end if;

   if v_existing is not null then
      update public.inventory_movements
      set movement_date=v_sold_at,
          qty_delta=-(v_item.qty::numeric*v_rec.qty_per_sale),
          notes=v_item.item_name
      where id=v_existing;
   else
      perform private.sync_inventory_baseline(v_rec.inventory_item_id);
      insert into public.inventory_movements
        (brand_id,inventory_item_id,movement_date,movement_type,qty_delta,
         reference_type,reference_id,source_key,system_generated,notes)
      values (v_brand,v_rec.inventory_item_id,v_sold_at,'SALE_CONSUMPTION',
              -(v_item.qty::numeric*v_rec.qty_per_sale),
              'sale_item',p_sale_item_id,
              'SALE_ITEM:'||p_sale_item_id::text||':'||v_rec.inventory_item_id::text,
              true,v_item.item_name)
      on conflict (brand_id,source_key)
        where source_key is not null and btrim(source_key)<>''
      do update set movement_date=excluded.movement_date,
                    qty_delta=excluded.qty_delta,notes=excluded.notes;
   end if;
 end loop;
 -- Removed components are not silently erased; surface these for reconciliation.
 -- Historical bookkeeping and unverified recipes remain unchanged.
end;
$function$;

revoke execute on function private.sync_sale_item_inventory_movement(uuid)
  from public,anon,authenticated;
grant execute on function private.sync_sale_item_inventory_movement(uuid)
  to service_role;

-- Recipe approval's prospective stock-risk simulation counts only source-verified quantities.
create or replace function private.assert_product_recipe_approval_v1(
  p_product_id uuid, p_brand_id uuid, p_effective_from date
)
returns void
language plpgsql
security definer
set search_path=''
as $fn$
declare
  v_review private.stock_recipe_owner_reviews_v1%rowtype;
  v_now date := timezone('Asia/Jakarta',now())::date;
  v_component_count bigint;
  v_verified_count bigint;
  v_unique_count bigint;
  v_bad_units bigint;
  v_review_snapshot jsonb;
  v_live_snapshot jsonb;
  v_risk record;
begin
  if auth.uid() is null or not private.is_owner()
     or not private.same_brand(p_brand_id)
     or not private.can_stock_write() then
    raise exception 'Active Owner permission required for recipe approval';
  end if;
  if p_effective_from is null or p_effective_from>v_now then
    raise exception 'Explicit effective date must not be null or in the future';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_brand_id::text, 3071));

  select * into v_review
  from private.stock_recipe_owner_reviews_v1 r
  where r.brand_id=p_brand_id and r.product_id=p_product_id
  order by r.reviewed_at desc,r.id desc
  limit 1;
  if not found or v_review.decision<>'EVIDENCE_RECORDED'
     or v_review.proposed_effective_from is distinct from p_effective_from
     or v_review.period_month<>date_trunc('month',p_effective_from)::date
     or length(btrim(coalesce(v_review.evidence_reference,'')))<12
     or length(btrim(coalesce(v_review.review_reason,'')))<30 then
    raise exception 'Latest Owner evidence review for exact recipe effective date is missing or on hold';
  end if;

  select count(*),
         count(*) filter(where c.bom_status='verified' and c.qty_per_sale>0),
         count(distinct c.inventory_item_id),
         count(*) filter(where i.id is null
            or nullif(btrim(i.unit),'') is null
            or lower(btrim(i.unit)) in ('purchase_unit','unknown','unit','?','-'))
  into v_component_count,v_verified_count,v_unique_count,v_bad_units
  from public.inventory_recipe_components c
  left join public.inventory_items i on i.id=c.inventory_item_id and i.brand_id=c.brand_id
  where c.product_id=p_product_id and c.brand_id=p_brand_id and c.active;
  if v_component_count=0 or v_component_count<>v_verified_count
    or v_component_count<>v_unique_count or v_bad_units<>0 then
    raise exception 'All active recipe ingredients need verified quantity and valid SKU unit';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'component_id',j.value->>'component_id',
    'sku_id',j.value->>'sku_id',
    'sku_name',j.value->>'sku_name',
    'unit',j.value->>'unit',
    'qty_per_sale',(j.value->>'qty_per_sale')::numeric,
    'bom_status',j.value->>'bom_status'
  ) order by j.value->>'component_id'),'[]'::jsonb)
  into v_review_snapshot
  from jsonb_array_elements(v_review.source_snapshot) as j(value);

  select coalesce(jsonb_agg(jsonb_build_object(
    'component_id',c.id::text,
    'sku_id',c.inventory_item_id::text,
    'sku_name',i.item_name,
    'unit',coalesce(i.unit,''),
    'qty_per_sale',c.qty_per_sale,
    'bom_status',c.bom_status
  ) order by c.id::text),'[]'::jsonb)
  into v_live_snapshot
  from public.inventory_recipe_components c
  join public.inventory_items i on i.id=c.inventory_item_id and i.brand_id=p_brand_id
  where c.brand_id=p_brand_id and c.product_id=p_product_id and c.active;

  if v_review_snapshot is distinct from v_live_snapshot then
    raise exception 'Recipe ingredient/quantity/unit changed after Owner review; review again';
  end if;

  if exists(
    select 1 from public.sale_items si join public.sales s on s.id=si.sale_id
    where si.product_id=p_product_id and si.qty_is_source is true
      and s.brand_id=p_brand_id
      and s.sold_at::date>=p_effective_from and s.sold_at::date>v_now
  ) then
    raise exception 'Future dated sale items must be reviewed before posting';
  end if;

  for v_risk in
    select r.inventory_item_id,r.item_name,r.tracking_active,r.baseline_date,r.system_qty,
      coalesce(sum(
        case when s.id is not null
                  and s.sold_at::date>r.baseline_date
                  and not exists(
                    select 1 from public.inventory_movements m
                    where m.brand_id=p_brand_id
                      and m.reference_type='sale_item'
                      and m.reference_id=si.id
                      and m.inventory_item_id=c.inventory_item_id
                      and m.movement_type='SALE_CONSUMPTION'
                      and m.system_generated
                  )
             then si.qty::numeric*c.qty_per_sale
             else 0::numeric end
      ),0)::numeric as prospective_usage
    from public.inventory_recipe_components c
    left join public.inventory_stock_reconciliation r
      on r.brand_id=p_brand_id and r.inventory_item_id=c.inventory_item_id
    left join public.sale_items si on si.product_id=p_product_id and si.qty_is_source is true
    left join public.sales s on s.id=si.sale_id
      and s.brand_id=p_brand_id and s.sold_at::date>=p_effective_from
      and s.sold_at::date<=v_now
    where c.brand_id=p_brand_id and c.product_id=p_product_id and c.active
    group by r.inventory_item_id,r.item_name,r.tracking_active,
             r.baseline_date,r.system_qty
  loop
    if v_risk.inventory_item_id is null or v_risk.tracking_active is distinct from true
       or v_risk.baseline_date is null or v_risk.system_qty is null then
      raise exception 'Physical stock checkpoint is required for every recipe SKU';
    end if;
    if v_risk.system_qty<0 or v_risk.system_qty<v_risk.prospective_usage then
      raise exception 'Stock risk for %: current % < prospective consumption %',
        v_risk.item_name,v_risk.system_qty,v_risk.prospective_usage;
    end if;
  end loop;
end;
$fn$;

revoke all on function private.assert_product_recipe_approval_v1(uuid,uuid,date)
  from public,anon,authenticated;

-- Do not calculate verified COGS for source rows whose Qty was not supplied.
create or replace function private.refresh_verified_sale_cogs_for_product(
  p_product_id uuid, p_from date default null, p_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_product public.products%rowtype;
  v_ver public.product_recipe_verifications%rowtype;
  v_from date;
  v_to date;
  v_reset integer:=0;
  v_updated integer:=0;
begin
  if auth.uid() is null then raise exception 'Authenticated user required'; end if;
  select * into v_product from public.products where id=p_product_id;
  if not found then raise exception 'Product not found'; end if;
  if not private.same_brand(v_product.brand_id) or not private.can_stock_write() then
    raise exception 'Stock write permission required for this brand';
  end if;

  select * into v_ver from public.product_recipe_verifications where product_id=p_product_id and status='verified';
  if not found or v_ver.effective_from is null then
    return jsonb_build_object('product_id',p_product_id,'updated_rows',0,'status','recipe_not_verified');
  end if;

  v_from:=greatest(coalesce(p_from,v_ver.effective_from),v_ver.effective_from);
  v_to:=coalesce(p_to,current_date);
  if v_to<v_from then raise exception 'Invalid COGS refresh date range'; end if;

  update public.sale_items si
  set unit_cogs=0,unit_cogs_source='missing',unit_cogs_confidence='unknown',unit_cogs_computed_at=null
  from public.sales s
  where s.id=si.sale_id and s.brand_id=v_product.brand_id and si.product_id=p_product_id
    and si.qty_is_source is true
    and s.sold_at between v_from and v_to
    and si.unit_cogs_source='verified_recipe_temporal_cost';
  get diagnostics v_reset=row_count;

  with calc as (
    select si.id,private.verified_product_cogs_at(p_product_id,s.sold_at) as cogs
    from public.sale_items si
    join public.sales s on s.id=si.sale_id
    where s.brand_id=v_product.brand_id and si.product_id=p_product_id
      and si.qty_is_source is true
      and s.sold_at between v_from and v_to
  )
  update public.sale_items si
  set unit_cogs=c.cogs,
      unit_cogs_source='verified_recipe_temporal_cost',
      unit_cogs_confidence='verified',
      unit_cogs_computed_at=now()
  from calc c
  where c.id=si.id and c.cogs is not null and c.cogs>0;
  get diagnostics v_updated=row_count;

  return jsonb_build_object('product_id',p_product_id,'from',v_from,'to',v_to,'reset_rows',v_reset,'updated_rows',v_updated);
end;
$function$;

-- All downstream read models must use only explicit source quantities.
create or replace view public.ui_stock_sales_link_audit_v1
with (security_invoker=true) as
with movement_refs as (
  select m.brand_id,m.reference_id as sale_item_id,
         count(*) as movement_rows,
         count(distinct m.inventory_item_id) as moved_skus
  from public.inventory_movements m
  where m.movement_type='SALE_CONSUMPTION'
    and m.reference_type='sale_item'
    and m.system_generated=true
  group by m.brand_id,m.reference_id
), recipe_refs as (
  select r.brand_id,r.product_id,
         count(*) filter(where r.active) as active_components,
         count(*) filter(where r.active and r.bom_status='verified') as verified_components
  from public.inventory_recipe_components r
  group by r.brand_id,r.product_id
), detail as (
  select s.brand_id,date_trunc('month',s.sold_at)::date as period_month,s.sold_at,
         si.id as sale_item_id,si.product_id,si.qty_is_source,
         coalesce(rc.active_components,0) as active_components,
         coalesce(rc.verified_components,0) as verified_components,
         rv.status as recipe_status,rv.effective_from,
         coalesce(mr.movement_rows,0) as movement_rows
  from public.sales s
  join public.sale_items si on si.sale_id=s.id
  left join recipe_refs rc on rc.brand_id=s.brand_id and rc.product_id=si.product_id
  left join public.product_recipe_verifications rv
    on rv.brand_id=s.brand_id and rv.product_id=si.product_id
  left join movement_refs mr on mr.brand_id=s.brand_id and mr.sale_item_id=si.id
)
select d.brand_id,d.period_month,
       count(*)::bigint as sale_item_rows,
       count(*) filter(where d.movement_rows>0)::bigint as linked_sale_item_rows,
       count(*) filter(where d.movement_rows=0)::bigint as unlinked_sale_item_rows,
       count(*) filter(where d.product_id is null)::bigint as unmapped_product_rows,
       count(*) filter(where d.active_components=0)::bigint as no_recipe_rows,
       count(*) filter(where d.active_components>0 and d.verified_components<d.active_components)::bigint as unverified_components_rows,
       count(*) filter(where d.qty_is_source is true and d.recipe_status='verified'
         and d.effective_from<=d.sold_at and d.active_components>0
         and d.active_components=d.verified_components)::bigint as eligible_verified_rows,
       count(*) filter(where d.recipe_status is distinct from 'verified' or d.effective_from is null)::bigint as awaiting_recipe_approval_rows,
       coalesce(sum(d.movement_rows),0)::bigint as sale_consumption_movements,
       max(d.sold_at) as latest_sale_date,
       count(*) filter(where d.qty_is_source is not true)::bigint as qty_source_unverified_rows
from detail d
group by d.brand_id,d.period_month;

revoke all on public.ui_stock_sales_link_audit_v1 from public,anon;
grant select on public.ui_stock_sales_link_audit_v1 to authenticated,service_role;
comment on view public.ui_stock_sales_link_audit_v1 is
  'Read-only sales-to-stock bridge audit. Consumption eligibility requires source Qty, approved recipe/effective date, verified BOM and checkpoint.';

create or replace view public.ui_stock_recipe_review_v1
with (security_invoker=true) as
with sold as (
  select s.brand_id,date_trunc('month',s.sold_at)::date as period_month,si.product_id,
         count(*)::bigint as sale_item_rows,
         count(*) filter(where si.qty_is_source is true)::bigint as qty_source_rows,
         coalesce(sum(si.qty) filter(where si.qty_is_source is true),0)::numeric as sold_units,
         min(s.sold_at)::date as first_sale_date,
         max(s.sold_at)::date as last_sale_date
  from public.sales s join public.sale_items si on si.sale_id=s.id
  where si.product_id is not null
  group by s.brand_id,date_trunc('month',s.sold_at)::date,si.product_id
), bom as (
  select c.brand_id,c.product_id,
         count(*) filter(where c.active)::bigint as active_components,
         count(*) filter(where c.active and c.bom_status='verified' and c.qty_per_sale>0)::bigint as verified_components,
         count(*) filter(where c.active and c.bom_status<>'verified')::bigint as pending_components
  from public.inventory_recipe_components c
  group by c.brand_id,c.product_id
)
select sold.brand_id,sold.period_month,sold.product_id,p.name as product_name,
       sold.sale_item_rows,sold.sold_units,sold.first_sale_date,sold.last_sale_date,
       coalesce(bom.active_components,0)::bigint as active_components,
       coalesce(bom.verified_components,0)::bigint as verified_components,
       coalesce(bom.pending_components,0)::bigint as pending_components,
       coalesce(rv.status,'missing')::text as recipe_status,rv.effective_from,
       case
         when coalesce(bom.active_components,0)=0 then 'missing_bom'
         when coalesce(bom.active_components,0)<>coalesce(bom.verified_components,0) then 'component_pending'
         when rv.status is distinct from 'verified' or rv.effective_from is null then 'product_approval_pending'
         when rv.effective_from>sold.first_sale_date then 'effective_date_partial'
         else 'eligible'
       end::text as review_state,
       sold.qty_source_rows
from sold
join public.products p on p.id=sold.product_id and p.brand_id=sold.brand_id
left join bom on bom.brand_id=sold.brand_id and bom.product_id=sold.product_id
left join public.product_recipe_verifications rv on rv.brand_id=sold.brand_id and rv.product_id=sold.product_id;

revoke all on public.ui_stock_recipe_review_v1 from public,anon;
grant select on public.ui_stock_recipe_review_v1 to authenticated,service_role;
comment on view public.ui_stock_recipe_review_v1 is
  'Read-only product recipe queue; sale_item_rows are product-name occurrences, sold_units counts only source-verified Qty.';

create or replace view public.ui_stock_recipe_component_impact_v1
with (security_invoker=true) as
with sold as (
  select s.brand_id,date_trunc('month',s.sold_at)::date as period_month,si.product_id,
         count(*)::bigint as sale_item_rows,
         coalesce(sum(si.qty),0)::numeric as sold_units
  from public.sales s join public.sale_items si on si.sale_id=s.id
  where si.product_id is not null and si.qty_is_source is true
  group by s.brand_id,date_trunc('month',s.sold_at)::date,si.product_id
)
select sold.brand_id,sold.period_month,sold.product_id,
       c.id as component_id,c.inventory_item_id,i.item_name as sku_name,
       coalesce(i.unit,'') as sku_unit,c.qty_per_sale,c.bom_status,c.evidence_note,
       sold.sale_item_rows,sold.sold_units,
       (sold.sold_units*c.qty_per_sale)::numeric as estimated_usage,
       coalesce(r.tracking_active,false) as tracking_active,
       case when r.tracking_active then r.system_qty else null end as current_system_qty,
       case when r.tracking_active then r.system_qty-(sold.sold_units*c.qty_per_sale) else null end as hypothetical_remaining_qty
from sold
join public.inventory_recipe_components c
  on c.brand_id=sold.brand_id and c.product_id=sold.product_id and c.active
join public.inventory_items i on i.id=c.inventory_item_id and i.brand_id=sold.brand_id
left join public.inventory_stock_reconciliation r
  on r.brand_id=sold.brand_id and r.inventory_item_id=c.inventory_item_id;

revoke all on public.ui_stock_recipe_component_impact_v1 from public,anon;
grant select on public.ui_stock_recipe_component_impact_v1 to authenticated,service_role;
comment on view public.ui_stock_recipe_component_impact_v1 is
  'Read-only product consumption scenario from source-verified sale quantities only; no Stock posting.';

create or replace view public.ui_stock_recipe_combined_impact_v1
with (security_invoker=true) as
with candidates as (
  select s.brand_id,date_trunc('month',s.sold_at)::date as period_month,s.sold_at::date as sale_date,
    si.id as sale_item_id,si.product_id,si.qty::numeric as sold_qty,
    c.inventory_item_id,c.qty_per_sale,c.bom_status,rv.status as recipe_status,rv.effective_from,
    coalesce(r.tracking_active,false) as tracking_active,r.system_qty,r.baseline_date,
    exists(
      select 1 from public.inventory_movements m
      where m.brand_id=s.brand_id and m.reference_type='sale_item' and m.reference_id=si.id
        and m.inventory_item_id=c.inventory_item_id and m.movement_type='SALE_CONSUMPTION' and m.system_generated
    ) as already_posted
  from public.sales s
  join public.sale_items si on si.sale_id=s.id and si.product_id is not null and si.qty_is_source is true
  join public.inventory_recipe_components c on c.brand_id=s.brand_id and c.product_id=si.product_id and c.active
  left join public.product_recipe_verifications rv on rv.brand_id=s.brand_id and rv.product_id=si.product_id
  left join public.inventory_stock_reconciliation r on r.brand_id=s.brand_id and r.inventory_item_id=c.inventory_item_id
  where s.sold_at::date<=timezone('Asia/Jakarta',now())::date
), sums as (
  select brand_id,period_month,inventory_item_id,
    count(distinct product_id)::bigint as contributing_products,
    count(distinct sale_item_id)::bigint as mapped_sale_items,
    count(*) filter(where already_posted)::bigint as existing_movement_matches,
    count(*) filter(where sale_date<=baseline_date)::bigint as lines_before_checkpoint,
    count(*) filter(where bom_status<>'verified')::bigint as unverified_component_lines,
    count(*) filter(where not already_posted and sale_date>baseline_date)::bigint as unposted_after_checkpoint_lines,
    coalesce(sum(case when not already_posted and sale_date>baseline_date then sold_qty*qty_per_sale else 0::numeric end),0)::numeric as hypothetical_usage,
    coalesce(sum(case when not already_posted and sale_date>baseline_date and recipe_status='verified'
      and effective_from<=sale_date and bom_status='verified' then sold_qty*qty_per_sale else 0::numeric end),0)::numeric as approved_candidate_usage
  from candidates group by brand_id,period_month,inventory_item_id
)
select x.brand_id,x.period_month,x.inventory_item_id,i.item_name as sku_name,coalesce(i.unit,'') as sku_unit,
  x.contributing_products,x.mapped_sale_items,x.existing_movement_matches,x.lines_before_checkpoint,
  x.unverified_component_lines,x.unposted_after_checkpoint_lines,x.hypothetical_usage,x.approved_candidate_usage,
  coalesce(r.tracking_active,false) as tracking_active,r.baseline_date,
  case when r.tracking_active then r.system_qty else null end as current_system_qty,
  case when r.tracking_active then r.system_qty-x.hypothetical_usage else null end as hypothetical_remaining_qty
from sums x
join public.inventory_items i on i.brand_id=x.brand_id and i.id=x.inventory_item_id
left join public.inventory_stock_reconciliation r on r.brand_id=x.brand_id and r.inventory_item_id=x.inventory_item_id;

revoke all on public.ui_stock_recipe_combined_impact_v1 from public,anon;
grant select on public.ui_stock_recipe_combined_impact_v1 to authenticated,service_role;
comment on view public.ui_stock_recipe_combined_impact_v1 is
  'Combined all-product unposted SKU scenario from source-verified Qty only; read-only, NEVER final inventory balance.';
