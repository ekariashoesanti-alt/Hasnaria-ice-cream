-- HSN-LOYA-15: accept Indonesian local mobile numbers up to 15 digits.
-- The frontend normalizes 08... to 628...; only the normalized valid rows
-- are sent to import_loyalty_majoo_v1. No rejected row payload is persisted.
begin;

do $$
declare
  v_definition text;
  v_signature regprocedure :=
    'public.import_loyalty_majoo_v1(date,text,text,timestamptz,jsonb)'::regprocedure;
begin
  v_definition := pg_get_functiondef(v_signature);

  if position('^628[0-9]{8,13}$' in v_definition) > 0 then
    raise notice 'Loyalty phone validation already supports up to 15 local digits.';
  elsif position('^628[0-9]{8,12}$' in v_definition) > 0 then
    v_definition := replace(
      v_definition,
      '^628[0-9]{8,12}$',
      '^628[0-9]{8,13}$'
    );
    execute v_definition;
  else
    raise exception 'Expected existing Loyalty phone validation was not found; migration aborted safely.';
  end if;
end
$$;

commit;
