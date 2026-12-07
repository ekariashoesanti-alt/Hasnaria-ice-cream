-- Purchase sync must not rebuild unrelated Sales and manual Expense journals.
-- Refresh the derived monthly cache, then reconcile only canonical Purchase journals
-- for an open period when the purchase bridge and journal are actually out of sync.
create or replace function private.sync_purchase_finance_all_open_v1()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_brand uuid:=private.my_brand_id();
  v_period record;
  v_status record;
  v_result jsonb:='[]'::jsonb;
  v_one jsonb;
  v_count integer:=0;
begin
  if v_brand is null or not private.same_brand(v_brand) or not private.has_capability('settings.manage') then
    raise exception 'Owner permission required';
  end if;

  for v_period in
    select ap.period_start,ap.period_end
    from public.accounting_periods ap
    where ap.brand_id=v_brand and ap.status='open'
      and exists(
        select 1 from public.offline_purchase_history p
        where p.brand_id=v_brand
          and coalesce(p.purchase_date,p.source_period) between ap.period_start and ap.period_end
      )
    order by ap.period_start
  loop
    perform private.refresh_finance_purchase_monthly_cache_v1(v_brand,v_period.period_start,v_period.period_end);
    select * into v_status
    from public.finance_purchase_sync_status_v1 s
    where s.brand_id=v_brand and s.period_month=v_period.period_start;
    if found and v_status.sync_required then
      v_one:=private.reconcile_purchase_classification_v2(v_brand,v_period.period_start,v_period.period_end);
      v_result:=v_result||jsonb_build_array(jsonb_build_object('period',v_period.period_start,'result',v_one));
      v_count:=v_count+1;
    end if;
  end loop;

  return jsonb_build_object(
    'brand_id',v_brand,
    'synced_periods',v_count,
    'details',v_result,
    'scope','purchase journals only; Sales and manual Expense journals untouched',
    'refreshed_at',now()
  );
end;
$function$;
