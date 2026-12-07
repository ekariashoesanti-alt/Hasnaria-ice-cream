-- Keep the cache's purchase_review fields limited to rows excluded from the P&L.
-- Provisional rows remain in their canonical inventory/expense bucket and are
-- disclosed by the provisional HPP status, not counted as excluded review items.
create or replace function private.refresh_finance_purchase_monthly_cache_v1(p_brand uuid,p_from date,p_to date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_rows integer:=0;
  v_from date;
  v_to date;
begin
  if p_brand is null or p_from is null or p_to is null or p_from>p_to then
    raise exception 'Invalid Purchase Finance cache range';
  end if;
  if not private.same_brand(p_brand)
     or not (private.has_capability('settings.manage') or private.can_import_module('purchasing')) then
    raise exception 'Purchase Finance cache refresh permission required';
  end if;
  v_from:=date_trunc('month',p_from::timestamp)::date;
  v_to:=(date_trunc('month',p_to::timestamp)+interval '1 month - 1 day')::date;
  delete from public.finance_purchase_monthly_cache
  where brand_id=p_brand and period_month between v_from and date_trunc('month',v_to::timestamp)::date;
  insert into public.finance_purchase_monthly_cache(
    brand_id,period_month,inventory_rows,inventory_purchase_amount,
    expense_rows,canonical_purchase_expense,purchase_review_rows,purchase_review_amount,refreshed_at
  )
  select
    u.brand_id,
    date_trunc('month',u.effective_date::timestamp)::date,
    count(*) filter(where u.accounting_treatment='inventory' and u.finance_status in ('posted','provisional') and coalesce(u.total_amount,0)>0),
    coalesce(sum(u.total_amount) filter(where u.accounting_treatment='inventory' and u.finance_status in ('posted','provisional') and coalesce(u.total_amount,0)>0),0),
    count(*) filter(where u.accounting_treatment='expense' and u.finance_status in ('posted','provisional') and coalesce(u.total_amount,0)>0),
    coalesce(sum(u.total_amount) filter(where u.accounting_treatment='expense' and u.finance_status in ('posted','provisional') and coalesce(u.total_amount,0)>0),0),
    count(*) filter(where u.finance_status='review_required'),
    coalesce(sum(u.total_amount) filter(where u.finance_status='review_required'),0),
    now()
  from public.ui_purchase_accounting_v1 u
  where u.brand_id=p_brand and u.effective_date between v_from and v_to
  group by u.brand_id,date_trunc('month',u.effective_date::timestamp)::date;
  get diagnostics v_rows=row_count;
  return jsonb_build_object('brand_id',p_brand,'from',v_from,'to',v_to,'periods',v_rows,'refreshed_at',now());
end;
$function$;
