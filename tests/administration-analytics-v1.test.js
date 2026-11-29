'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync('administration-analytics-v1.js','utf8');
const css=fs.readFileSync('administration-analytics-v1.css','utf8');
const admin=fs.readFileSync('administration-v1.js','utf8');
test('Expense analytics mounts inside the real Pengeluaran tab and cache-refreshes V2 assets',()=>{
 assert.match(admin,/administration-analytics-v1\.js\?v=3/);
 assert.match(admin,/administration-analytics-v1\.css\?v=2/);
 assert.match(js,/HOST='administrasi'/);
 assert.match(css,/#administrasi/);
});
test('Expense analytics reads its dedicated operational history, not purchase journals or stock',()=>{
 assert.match(js,/offline_ops_history/);
 assert.match(js,/source_period/);
 assert.doesNotMatch(js,/ui_administration_detail_v1/);
 assert.doesNotMatch(js,/finance_journal_entries|finance_journal_lines|offline_purchase_history/);
});
test('Expense analytics separates fixed, variable and investment costs and builds a 12-period trend',()=>{
 assert.match(js,/Biaya Tetap/);
 assert.match(js,/Biaya Variabel/);
 assert.match(js,/Belanja Investasi/);
 assert.match(js,/slice\(-12\)/);
 assert.match(js,/Trend Keseluruhan Pengeluaran/);
});
test('Workbook parser uses B OPERASIONAL actual column D and side detail column M',()=>{
 assert.match(js,/B OPERASIONAL/);
 assert.match(js,/actual=n\(r\[3\]\)/);
 assert.match(js,/estimate=n\(r\[2\]\)/);
 assert.match(js,/sideHeader=clean\(r\[10\]\)/);
 assert.match(js,/sideItem=clean\(r\[11\]\),sideAmount=n\(r\[12\]\)/);
 assert.match(js,/estimate_omset/);
 assert.match(js,/actual_amount/);
});
test('Upload persists idempotently as operational history with owner guard and file hash',()=>{
 assert.match(js,/isOwner\(\)/);
 assert.match(js,/crypto\.subtle\.digest\('SHA-256'/);
 assert.match(js,/offline_ops_history'\)\.upsert/);
 assert.match(js,/onConflict:'brand_id,source_file,section,item_name'/);
 assert.match(js,/original_file:S\.file/);
});
test('Upload is isolated from Finance journal and inventory mutations',()=>{
 assert.doesNotMatch(js,/finance_journal_entries|finance_journal_lines|inventory_items|inventory_movements/);
 assert.doesNotMatch(js,/\.from\(['"]expenses['"]\)\.(?:insert|update|upsert|delete)/i);
});
test('Analytics CSS is scoped to the Pengeluaran tab and has no global body selector',()=>{
 assert.match(css,/#administrasi/);
 assert.doesNotMatch(css,/(^|,)\s*body\s*\{/);
});
