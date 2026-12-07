-- Align Purchase UI/cache treatment with the canonical Finance journal bridge.
-- Account 6120 is the inventory/COGS bucket; it must not be classified as operating expense
-- merely because a matching finance bridge row exists.
create or replace view public.ui_purchase_accounting_v1
with (security_invoker=true)
as
select
  p.id as source_history_id,
  p.brand_id,
  p.source_period,
  p.source_file,
  p.row_no,
  p.purchase_date,
  coalesce(e.purchase_date,p.purchase_date,p.source_period) as effective_date,
  case
    when p.purchase_date is not null then 'actual_date'::text
    when e.source_history_id is not null and coalesce(p.raw_data->>'analytics_kind','')='cost_component' then 'period_summary'::text
    else 'period_fallback'::text
  end as date_basis,
  p.item_name,
  p.quantity_text,
  p.quantity_numeric,
  p.unit_text,
  p.unit_price,
  p.total_amount,
  p.payment_method,
  p.inventory_item_id,
  p.mapping_status,
  p.expense_category as rule_expense_category,
  coalesce(nullif(p.raw_data->>'analytics_group',''),'Belum diklasifikasi') as analytics_group,
  coalesce(nullif(p.raw_data->>'analytics_category',''),nullif(p.expense_category,''),'Lainnya') as analytics_category,
  coalesce(nullif(p.raw_data->>'analytics_kind',''),'purchase_item') as analytics_kind,
  case
    when p.mapping_status='payment_candidate' then 'payment_review'::text
    when e.source_history_id is not null and e.expense_account_code='6120' then 'inventory'::text
    when e.source_history_id is not null then 'expense'::text
    when p.mapping_status=any(array['inventory_alias','exact_name']) then 'inventory'::text
    when coalesce(p.raw_data->>'analytics_group','')='Investasi' then 'asset_review'::text
    when coalesce(p.raw_data->>'analytics_group','')=any(array['Administrasi','Karyawan']) then 'expense_review'::text
    else 'classification_review'::text
  end as accounting_treatment,
  case
    when p.mapping_status='payment_candidate' then 'Review pembayaran/cicilan'::text
    when e.source_history_id is not null and e.expense_account_code='6120' then 'Persediaan'::text
    when e.source_history_id is not null then 'Beban periode'::text
    when p.mapping_status=any(array['inventory_alias','exact_name']) then 'Persediaan'::text
    when coalesce(p.raw_data->>'analytics_group','')='Investasi' then 'Kandidat aset tetap'::text
    when coalesce(p.raw_data->>'analytics_group','')=any(array['Administrasi','Karyawan']) then 'Kandidat beban'::text
    else 'Perlu klasifikasi'::text
  end as accounting_label,
  case
    when e.source_history_id is not null then e.expense_account_code
    when p.mapping_status=any(array['inventory_alias','exact_name']) then '1300'::text
    when coalesce(p.raw_data->>'analytics_group','')='Investasi' then '1500'::text
    when coalesce(p.raw_data->>'analytics_group','')='Administrasi' then '6100'::text
    when coalesce(p.raw_data->>'analytics_group','')='Karyawan' then '6200'::text
    else '1990'::text
  end as debit_account_code,
  case
    when e.source_history_id is not null then e.counter_account_code
    when upper(btrim(coalesce(p.payment_method,'')))=any(array['TUNAI','CASH']) then '1000'::text
    when upper(btrim(coalesce(p.payment_method,'')))=any(array['REK MANDIRI','TRANSFER','TF','QRIS']) then '1100'::text
    when upper(coalesce(p.payment_method,'')) like '%UTANG%' or upper(coalesce(p.payment_method,'')) like '%PAYLATER%' then '2000'::text
    else '2190'::text
  end as counter_account_code,
  case
    when p.mapping_status='payment_candidate' then 'review_required'::text
    when e.source_history_id is not null then e.journal_status
    when p.mapping_status=any(array['inventory_alias','exact_name']) then
      case
        when p.purchase_date is null then 'review_required'::text
        when upper(btrim(coalesce(p.payment_method,'')))=any(array['TUNAI','CASH','REK MANDIRI','TRANSFER','TF','QRIS'])
          or upper(coalesce(p.payment_method,'')) like '%UTANG%'
          or upper(coalesce(p.payment_method,'')) like '%PAYLATER%' then 'posted'::text
        else 'provisional'::text
      end
    when coalesce(p.raw_data->>'analytics_group','')='Investasi' then 'review_required'::text
    else 'review_required'::text
  end as finance_status,
  p.raw_data,
  p.notes
from public.purchase_inventory_bridge p
left join public.finance_purchase_expense_bridge_v1 e
  on e.source_history_id=p.id and e.brand_id=p.brand_id;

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
    count(*) filter(where u.finance_status in ('review_required','provisional')),
    coalesce(sum(u.total_amount) filter(where u.finance_status in ('review_required','provisional')),0),
    now()
  from public.ui_purchase_accounting_v1 u
  where u.brand_id=p_brand and u.effective_date between v_from and v_to
  group by u.brand_id,date_trunc('month',u.effective_date::timestamp)::date;

  get diagnostics v_rows=row_count;
  return jsonb_build_object('brand_id',p_brand,'from',v_from,'to',v_to,'periods',v_rows,'refreshed_at',now());
end;
$function$;
