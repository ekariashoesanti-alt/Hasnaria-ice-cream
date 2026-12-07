/* Finance purchase cache refresh and journal-scope regression guard. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const sync=fs.readFileSync(path.join(root,'finance-provisional-sync-v1.js'),'utf8');
const ceo=fs.readFileSync(path.join(root,'owner-ceo-kpi-v1.js'),'utf8');
const migration=fs.readFileSync(path.join(root,'supabase/migrations/20261207170000_scope_purchase_sync_to_purchase_journals.sql'),'utf8');
const cacheMigration=fs.readFileSync(path.join(root,'supabase/migrations/20261207180000_align_purchase_accounting_cache.sql'),'utf8');
const reviewMigration=fs.readFileSync(path.join(root,'supabase/migrations/20261207181000_keep_review_cache_excluded_only.sql'),'utf8');
assert.match(sync,/addEventListener\('hasnaria:purchase-imported',[\s\S]*?syncAll\(true\)/,
 'a committed Purchase import must force a fresh finance cache sync');
assert.match(sync,/syncPending=true/,'an import arriving during sync must be queued, not dropped');
assert.match(sync,/Pembelian bulan ini tercatat sebagai beban pembelian\/operasional/,
 'the provisional HPP note must distinguish purchase expenses from inventory purchases');
assert.match(sync,/item pembelian senilai .* masih review dan belum masuk perhitungan laba/,
 'review purchases must be explicitly disclosed');
assert.match(ceo,/purchase_review_rows,purchase_review_amount/,
 'CEO finance query must read review counts and amounts');
assert.match(migration,/private\.reconcile_purchase_classification_v2\(v_brand,v_period\.period_start,v_period\.period_end\)/,
 'purchase sync must reconcile only canonical purchase journals');
assert.doesNotMatch(migration,/public\.rebuild_finance_journal_v1/,
 'purchase sync must not rebuild unrelated sales and manual expense journals');
console.log('Hasnaria finance purchase sync safety: PASS');
