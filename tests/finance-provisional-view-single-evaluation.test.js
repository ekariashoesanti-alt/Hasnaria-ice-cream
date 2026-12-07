/* Provisional Finance view must evaluate the monthly statement once. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const migration=fs.readFileSync(path.join(root,'supabase/migrations/20261207190000_materialize_provisional_income_statement.sql'),'utf8');
assert.match(migration,/f as materialized/i,'monthly statement must be materialized once');
assert.equal((migration.match(/finance_income_statement_monthly_v1/g)||[]).length,1,'the expensive monthly statement view must be referenced only once');
assert.match(migration,/left join f using\(brand_id,period_month\)/,'the materialized statement must be reused for P&L fields');
assert.match(migration,/select brand_id,period_month from f/,'month keys must be derived from the same materialized result');
console.log('Hasnaria provisional Finance single-evaluation regression: PASS');
