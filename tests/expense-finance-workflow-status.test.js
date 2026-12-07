const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const migration=fs.readFileSync('supabase/migrations/20261207203000_expense_finance_respect_workflow_tags.sql','utf8');
const core=fs.readFileSync('core-app.js','utf8');

test('Expense journal sync honors workflow tags stored in notes',()=>{
 assert.match(migration,/H:pending_approval/);
 assert.match(migration,/H:approved/);
 assert.match(migration,/H:rejected/);
 assert.match(migration,/v_workflow_status not in \('recorded','approved'\)/);
});

test('operational Expense entry and approval/rejection notify Finance after successful writes',()=>{
 assert.match(core,/hasnaria:expense-saved/);
 assert.match(core,/data-ok/);
 assert.match(core,/data-no/);
 assert.match(core,/var saved = await db\.from\("expenses"\)\.update\(\{ notes: wrap\("approved"/);
 assert.match(core,/var saved = await db\.from\("expenses"\)\.update\(\{ notes: wrap\("rejected"/);
});
