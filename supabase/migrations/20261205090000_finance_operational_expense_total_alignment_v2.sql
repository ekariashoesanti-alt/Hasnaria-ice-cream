-- Use approved Operational > Pengeluaran as the authoritative P&L total when present.
-- Investment rows are excluded. Historical purchase journals and source rows are untouched.
create or replace function private.get_finance_management_period_v1(p_brand uuid, p_period date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_period date:=date_trunc('month',p_period::timestamp)::date;
  v_prev date;
  v_result jsonb;
begin
  if not private.same_brand(p_brand) then raise exception 'Brand is outside your access'; end if;
  select max(period_start) into v_prev from public.accounting_periods where brand_id=p_brand and period_start<v_period;
  with tb as materialized (
    select * from public.finance_trial_balance_monthly_v1 where brand_id=p_brand and period_month in (v_period,v_prev)
  ), ledger as (
    select brand_id,period_month,
      coalesce(sum(period_credit-period_debit) filter(where account_type='REVENUE' and account_code='4000'),0)::numeric(18,2) revenue_sales,
      coalesce(sum(period_credit-period_debit) filter(where account_type='REVENUE' and account_code<>'4000'),0)::numeric(18,2) other_income,
      coalesce(sum(period_debit-period_credit) filter(where account_type='EXPENSE' and account_code not in ('6400','6500')),0)::numeric(18,2) ledger_operating_expense,
      coalesce(sum(period_debit-period_credit) filter(where account_code='6400'),0)::numeric(18,2) finance_expense,
      coalesce(sum(period_debit-period_credit) filter(where account_code='6500'),0)::numeric(18,2) tax_expense,
      coalesce(sum(period_debit-period_credit) filter(where account_type='COGS'),0)::numeric(18,2) legacy_cogs_ignored
    from tb group by brand_id,period_month
  ), purchase as (
    select brand_id,period_month,admin_expense,maintenance_expense,raw_material_expense,personnel_expense,total_purchase_expense,purchase_rows,review_rows,review_amount
    from public.finance_purchase_expense_monthly_v1 where brand_id=p_brand and period_month in (v_period,v_prev)
  ), operational as (
    select brand_id,source_period period_month,
      sum(amount) filter(where coalesce(raw_data->>'cost_type','')<>'investment')::numeric(18,2) operational_expense_total,
      sum(amount) filter(where raw_data->>'cost_type'='investment')::numeric(18,2) operational_investment_total,
      count(*) filter(where coalesce(raw_data->>'cost_type','')<>'investment')::bigint operational_expense_rows,
      sum(amount) filter(where raw_data->>'category_label' in ('Administrasi','Internet','Sewa','Promosi','Utilitas','Lainnya'))::numeric(18,2) mapped_admin_expense,
      sum(amount) filter(where raw_data->>'category_label'='Konsumsi Karyawan')::numeric(18,2) mapped_maintenance_expense,
      sum(amount) filter(where raw_data->>'category_label'='Bahan Baku')::numeric(18,2) mapped_raw_material_expense,
      sum(amount) filter(where raw_data->>'category_label'='Karyawan')::numeric(18,2) mapped_personnel_expense
    from public.offline_ops_history
    where brand_id=p_brand and source_period in (v_period,v_prev) and raw_data->>'approved_reconciliation'='true'
    group by brand_id,source_period
  ), months as (
    select period_month from ledger union select period_month from purchase union select period_month from operational
    union select v_period where v_period is not null union select v_prev where v_prev is not null
  ), base as (
    select p_brand brand_id,m.period_month,
      coalesce(l.revenue_sales,0)::numeric(18,2) revenue_sales,
      coalesce(l.other_income,0)::numeric(18,2) other_income,
      coalesce(case when o.operational_expense_total is not null then o.mapped_admin_expense else p.admin_expense end,0)::numeric(18,2) admin_expense,
      coalesce(case when o.operational_expense_total is not null then o.mapped_maintenance_expense else p.maintenance_expense end,0)::numeric(18,2) maintenance_expense,
      coalesce(case when o.operational_expense_total is not null then o.mapped_raw_material_expense else p.raw_material_expense end,0)::numeric(18,2) raw_material_expense,
      coalesce(case when o.operational_expense_total is not null then o.mapped_personnel_expense else p.personnel_expense end,0)::numeric(18,2) personnel_expense,
      case when o.operational_expense_total is not null then 0::numeric(18,2) else greatest(coalesce(p.total_purchase_expense,0)-coalesce(p.admin_expense,0)-coalesce(p.maintenance_expense,0)-coalesce(p.raw_material_expense,0)-coalesce(p.personnel_expense,0),0)::numeric(18,2) end other_purchase_expense,
      coalesce(p.total_purchase_expense,0)::numeric(18,2) total_purchase_expense,
      greatest(coalesce(l.ledger_operating_expense,0)-coalesce(p.total_purchase_expense,0),0)::numeric(18,2) other_operating_expense,
      o.operational_expense_total,
      coalesce(o.operational_investment_total,0)::numeric(18,2) operational_investment_total,
      coalesce(o.operational_expense_rows,0)::bigint operational_expense_rows,
      coalesce(l.finance_expense,0)::numeric(18,2) finance_expense,
      coalesce(l.tax_expense,0)::numeric(18,2) tax_expense,
      coalesce(p.purchase_rows,0)::bigint purchase_rows,
      coalesce(p.review_rows,0)::bigint review_rows,
      coalesce(p.review_amount,0)::numeric(18,2) review_amount,
      coalesce(l.legacy_cogs_ignored,0)::numeric(18,2) legacy_cogs_ignored
    from months m left join ledger l on l.period_month=m.period_month
    left join purchase p on p.period_month=m.period_month left join operational o on o.period_month=m.period_month
  ), calc as (
    select b.*,
      coalesce(operational_expense_total,total_purchase_expense+other_operating_expense)::numeric(18,2) total_operating_expense,
      (revenue_sales+other_income-coalesce(operational_expense_total,total_purchase_expense+other_operating_expense)-finance_expense)::numeric(18,2) profit_before_tax,
      (revenue_sales+other_income-coalesce(operational_expense_total,total_purchase_expense+other_operating_expense)-finance_expense-tax_expense)::numeric(18,2) profit_after_tax,
      case when operational_expense_total is not null then 'approved_operational_expense' else 'purchase_journal_fallback' end::text report_basis
    from base b
  )
  select jsonb_build_object(
    'period',v_period,'previous_period',v_prev,
    'current',(select to_jsonb(c) from calc c where c.period_month=v_period),
    'previous',(select to_jsonb(c) from calc c where c.period_month=v_prev),
    'purchase_control_current',(select to_jsonb(r) from public.finance_purchase_reconciliation_monthly_v1 r where r.brand_id=p_brand and r.period_month=v_period),
    'purchase_control_previous',(select to_jsonb(r) from public.finance_purchase_reconciliation_monthly_v1 r where r.brand_id=p_brand and r.period_month=v_prev),
    'concept',jsonb_build_object('label','Laporan Manajemen · Basis Pengeluaran Operasional','purchase_value','included_once_in_operational_total','stock_value','quantity_only','investment','excluded_from_operating_expense','finance_source','approved_operational_snapshot_with_legacy_fallback','purchase_total_source','finance_purchase_expense_monthly_v1')
  ) into v_result;
  return v_result;
end;
$$;