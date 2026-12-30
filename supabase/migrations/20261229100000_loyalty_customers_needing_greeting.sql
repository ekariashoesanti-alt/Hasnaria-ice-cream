-- HSN-716: owner-only read model for customers who need a greeting.
-- Requires complete reports for selected month and both immediately preceding months.
-- A customer qualifies when present in both previous snapshots and absent in selected snapshot.
begin;
create or replace function public.get_loyalty_customers_needing_greeting_v1(
  p_period_month date default null,
  p_search text default '',
  p_limit integer default 3,
  p_offset integer default 0
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_brand uuid;
  v_period date;
  v_prev1 date;
  v_prev2 date;
  v_year_start date;
  v_search text;
  v_digits text;
  v_out jsonb;
begin
  select u.brand_id into v_brand
  from public.user_profiles u
  where u.id=auth.uid() and u.status='active' and u.role='owner';
  if v_brand is null then
    raise exception 'Akses daftar pelanggan hanya untuk Owner aktif.' using errcode='42501';
  end if;
  v_period:=coalesce(p_period_month,date_trunc('month',now() at time zone 'Asia/Jakarta')::date);
  if v_period<>date_trunc('month',v_period)::date
     or extract(year from v_period) not between 2020 and 2100
     or p_limit is null or p_limit not between 1 and 100
     or p_offset is null or p_offset not between 0 and 100000
     or length(coalesce(p_search,''))>100 then
    raise exception 'Parameter filter Pelanggan Perlu Disapa tidak valid.';
  end if;
  v_prev1:=(v_period-interval '1 month')::date;
  v_prev2:=(v_period-interval '2 months')::date;
  v_year_start:=make_date(extract(year from v_period)::int,1,1);
  v_search:=lower(btrim(coalesce(p_search,'')));
  v_digits:=regexp_replace(coalesce(p_search,''),'[^0-9]','','g');

  with required_batches as (
    select b.id,b.period_month,b.source_file
    from public.loyalty_import_batches b
    where b.brand_id=v_brand and b.is_current
      and b.period_month in (v_period,v_prev1,v_prev2)
  ),
  coverage as (select count(*)::int as n from required_batches),
  target_batch as (
    select id,source_file from required_batches where period_month=v_period
  ),
  qualifying as (
    select s.customer_id
    from public.loyalty_customer_snapshots s
    join required_batches b on b.id=s.batch_id
    where s.brand_id=v_brand and b.period_month in (v_prev1,v_prev2)
    group by s.customer_id
    having count(distinct s.period_month)=2
  ),
  totals as (
    select s.customer_id,
      (array_agg(s.source_name order by s.period_month desc,s.source_row))[1] as name,
      right(max(c.phone),4) as phone_last4,
      max(c.phone) as phone_search,
      sum(s.period_visits)::bigint as visits,
      sum(s.period_revenue)::numeric as revenue,
      max(s.last_visit_at) as last_visit_at,
      min(s.registration_date) as registration_date,
      (array_agg(s.registration_outlet order by s.period_month desc))[1] as registration_outlet
    from public.loyalty_customer_snapshots s
    join public.loyalty_import_batches b on b.id=s.batch_id and b.is_current
    join public.customers c on c.id=s.customer_id and c.brand_id=v_brand
    where s.brand_id=v_brand and s.period_month between v_year_start and v_period
    group by s.customer_id
  ),
  matching as (
    select t.* from qualifying q
    join totals t on t.customer_id=q.customer_id
    where not exists(
      select 1 from public.loyalty_customer_snapshots current_s
      join target_batch tb on tb.id=current_s.batch_id
      where current_s.customer_id=q.customer_id
    )
    and (v_search='' or position(v_search in lower(t.name))>0
      or (v_digits<>'' and position(v_digits in regexp_replace(t.phone_search,'[^0-9]','','g'))>0))
  ),
  ranked as (
    select row_number() over(order by last_visit_at desc nulls last,lower(name),customer_id) as item_rank,
      customer_id,name,phone_last4,visits,revenue,last_visit_at,registration_date,registration_outlet,
      case when visits>=3 then 'high_frequency' when visits=2 then 'repeat' else 'single' end as segment
    from matching
  )
  select jsonb_build_object(
    'status',case when (select n from coverage)<3 then 'insufficient_coverage' else 'ok' end,
    'scope','needs_greeting',
    'period_month',v_period,
    'batch',(select jsonb_build_object('period_month',v_period,'source_file',source_file) from target_batch),
    'matched_rows',case when (select n from coverage)<3 then 0 else (select count(*) from matching) end,
    'customers',case when (select n from coverage)<3 then '[]'::jsonb else
      (select coalesce(jsonb_agg(to_jsonb(p)-'item_rank' order by p.item_rank),'[]'::jsonb)
       from (select * from ranked where item_rank>p_offset and item_rank<=p_offset+p_limit) p) end
  ) into v_out;
  return v_out;
end;
$$;
revoke all on function public.get_loyalty_customers_needing_greeting_v1(date,text,integer,integer)
  from public,anon,authenticated;
grant execute on function public.get_loyalty_customers_needing_greeting_v1(date,text,integer,integer)
  to authenticated;
comment on function public.get_loyalty_customers_needing_greeting_v1(date,text,integer,integer)
is 'Owner-only read-only list: present in each of previous two current monthly Majoo snapshots and absent from selected current month; returns no list if three-month coverage is incomplete.';
commit;
