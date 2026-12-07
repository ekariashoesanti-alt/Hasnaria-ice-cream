const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const migration=fs.readFileSync('supabase/migrations/20261207200000_expense_finance_journal_autosync_v1.sql','utf8');
const core=fs.readFileSync('core-app.js','utf8');
const sales=fs.readFileSync('sales-import-v2.js','utf8');
const finance=fs.readFileSync('finance-accuracy-v6.js','utf8');
const noHpp=fs.readFileSync('finance-no-hpp-mode-v1.js','utf8');
const purchaseBasis=fs.readFileSync('finance-purchase-basis-v1.js','utf8');

test('manual expenses sync transactionally to a balanced canonical journal',()=>{
 assert.match(migration,/after insert or update or delete on public\.expenses/i);
 assert.match(migration,/source_history_id is not null/i,'purchase mirrors must not be double-counted');
 assert.match(migration,/status not in \('recorded','approved'\)/i,'pending and rejected expenses must not post');
 assert.match(migration,/source_type='expense'/i);
 assert.match(migration,/account_code,debit,credit,memo/i);
 assert.match(migration,/'2190',0,v_expense\.amount/i);
 assert.match(migration,/sync_source','expenses_trigger_v1'/i);
});

test('Sales import and Expense entry notify Finance after successful persistence',()=>{
 assert.match(sales,/hasnaria:sales-saved/);
 assert.match(core,/hasnaria:expense-saved/);
 assert.match(finance,/hasnaria:sales-saved/);
 assert.match(finance,/hasnaria:expense-saved/);
 assert.match(finance,/state\.pack=null/);
 assert.match(finance,/sourceDirty=true/);
});

test('all Finance overlays invalidate cached report data on source changes',()=>{
 assert.match(noHpp,/hasnaria:sales-saved/);
 assert.match(noHpp,/hasnaria:expense-saved/);
 assert.match(purchaseBasis,/hasnaria:sales-saved/);
 assert.match(purchaseBasis,/hasnaria:expense-saved/);
});
