-- Real-time canonical journal synchronization for manually entered expenses.
-- Imported purchase mirrors (source_history_id IS NOT NULL) remain owned by
-- the Purchase bridge and are intentionally excluded to prevent double counting.
create or replace function private.sync_expense_finance_journal_by_id_v1(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_expense public.expenses%rowtype;
  v_entry_id uuid;
  v_account_code text;
begin
  select * into v_expense
  from public.expenses
  where id=p_expense_id;

  if not found then
    delete from public.finance_journal_entries
    where source_type='expense' and source_key='expense:'||p_expense_id::text;
    return;
  end if;

  -- Expense rows mirrored from offline Purchase are accounted for by the
  -- canonical Purchase bridge, never by the manual Expense journal.
  if v_expense.source_history_id is not null
     or v_expense.status not in ('recorded','approved')
     or coalesce(v_expense.amount,0)<=0 then
    delete from public.finance_journal_entries
    where brand_id=v_expense.brand_id
      and source_type='expense'
      and source_id=v_expense.id;
    return;
  end if;

  v_account_code:=case
    when lower(coalesce(v_expense.category,'')) ~ '(gaji|salary|wage|employee|karyawan|kepegawaian)' then '6200'
    when lower(coalesce(v_expense.category,'')) ~ '(admin|atk|office|perizin|license|lisensi|printing)' then '6100'
    when lower(coalesce(v_expense.category,'')) ~ '(depres|penyusutan)' then '6300'
    when lower(coalesce(v_expense.category,'')) ~ '(bunga|bank|finance|keuangan)' then '6400'
    when lower(coalesce(v_expense.category,'')) ~ '(pajak|tax)' then '6500'
    else '6000'
  end;

  insert into public.finance_journal_entries(
    brand_id,entry_date,source_type,source_id,source_key,
    description,status,auto_generated,metadata
  ) values (
    v_expense.brand_id,v_expense.expense_date,'expense',v_expense.id,
    'expense:'||v_expense.id::text,
    coalesce(nullif(btrim(v_expense.category),''),'Beban operasional'),
    'provisional',true,
    jsonb_build_object('category',v_expense.category,
      'legacy_payment_account','unknown',
      'sync_source','expenses_trigger_v1',
      'source_history_id',v_expense.source_history_id)
  )
  on conflict (brand_id,source_key) do update set
    entry_date=excluded.entry_date,
    source_type='expense',
    source_id=excluded.source_id,
    description=excluded.description,
    status='provisional',
    auto_generated=true,
    metadata=excluded.metadata,
    updated_at=now()
  returning id into v_entry_id;

  delete from public.finance_journal_lines where entry_id=v_entry_id;
  insert into public.finance_journal_lines(
    entry_id,brand_id,line_no,account_code,debit,credit,memo
  ) values
    (v_entry_id,v_expense.brand_id,1,v_account_code,v_expense.amount,0,
      coalesce(v_expense.category,'Beban operasional')),
    (v_entry_id,v_expense.brand_id,2,'2190',0,v_expense.amount,
      'Sumber pembayaran belum direkonsiliasi');
end;
$function$;

create or replace function private.sync_expense_finance_journal_trigger_v1()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
begin
  if tg_op='DELETE' then
    delete from public.finance_journal_entries
    where brand_id=old.brand_id and source_type='expense' and source_id=old.id;
    return old;
  end if;

  if tg_op='UPDATE' and (old.brand_id is distinct from new.brand_id or old.id is distinct from new.id) then
    delete from public.finance_journal_entries
    where brand_id=old.brand_id and source_type='expense' and source_id=old.id;
  end if;

  perform private.sync_expense_finance_journal_by_id_v1(new.id);
  return new;
end;
$function$;

drop trigger if exists trg_expenses_finance_journal_autosync_v1 on public.expenses;
create trigger trg_expenses_finance_journal_autosync_v1
after insert or update or delete on public.expenses
for each row execute function private.sync_expense_finance_journal_trigger_v1();

-- Backfill only eligible standalone manual expenses in open periods.
do $function$
declare r record;
begin
  for r in
    select e.id
    from public.expenses e
    join public.accounting_periods ap
      on ap.brand_id=e.brand_id
     and e.expense_date between ap.period_start and ap.period_end
     and ap.status='open'
    where e.source_history_id is null
      and e.status in ('recorded','approved')
      and coalesce(e.amount,0)>0
      and not exists (
        select 1 from public.finance_journal_entries j
        where j.brand_id=e.brand_id
          and j.source_type='expense'
          and j.source_id=e.id
      )
  loop
    perform private.sync_expense_finance_journal_by_id_v1(r.id);
  end loop;
end;
$function$;
