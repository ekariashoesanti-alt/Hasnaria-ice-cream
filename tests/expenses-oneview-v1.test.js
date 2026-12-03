'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const page=fs.readFileSync('expenses-oneview-v1.js','utf8');
const css=fs.readFileSync('expenses-oneview-v1.css','utf8');
const operational=fs.readFileSync('operational-v1.js','utf8');

test('Pengeluaran tab mounts the independent one-view page, not the legacy administration renderer',()=>{
 assert.match(operational,/expenses-oneview-v1\.js\?v=5/);
 assert.match(operational,/__HASNARIA_EXPENSES_ONEVIEW\.mount/);
 assert.doesNotMatch(operational,/administration-v1\.js\?v=20/);
});
test('Independent page renders the four agreed sections and compact KPI row',()=>{
 for(const label of ['01. Komposisi Pengeluaran','02. Tren Pengeluaran (Akumulasi 12 Bulan)','03. Struktur Biaya Periode','04. Rincian Transaksi Pengeluaran'])assert.ok(page.includes(label),label);
 assert.match(page,/e1-kpis/);
 assert.match(page,/e1-analysis/);
 assert.match(css,/grid-template-columns:1\.12fr 1\.12fr \.9fr/);
});
test('Page reads operational history and expense fallback without changing finance or inventory',()=>{
 assert.match(page,/offline_ops_history/);
 assert.match(page,/from\('expenses'\)/);
 assert.match(page,/latestByPeriod/);
 assert.match(page,/cost_type/);
 assert.doesNotMatch(page,/finance_journal_entries|finance_journal_lines|inventory_items|inventory_movements/);
});
test('Excel upload remains owner-only and persists idempotently to offline operational history',()=>{
 assert.match(page,/function parseFile\(file\)/);
 assert.match(page,/crypto\.subtle\.digest\('SHA-256'/);
 assert.match(page,/offline_ops_history'\)\.upsert/);
 assert.match(page,/onConflict:'brand_id,source_file,section,item_name'/);
 assert.match(page,/function owner\(\)/);
});
test('Categories are grouped into the seven mockup legend groups and show percentage plus value',()=>{
 assert.match(page,/function pie\(a\)/);
 assert.match(page,/var grouped=\{\},main=\['Karyawan','Bahan Baku','Sewa','Promosi','Investasi','Utilitas'\]/);
 assert.match(page,/var g=main\.indexOf\(k\)>=0\?k:'Lainnya'/);
 assert.match(page,/pct\(x\[1\],sum\)/);
});
test('Structure panel is the compact four-row summary, not a monthly scroll table',()=>{
 assert.match(page,/function structureMarkup\(\)/);
 assert.ok(page.includes('<th>Komponen</th><th>Nilai</th><th>% Total</th>'));
 assert.match(page,/Investasi \(terpisah\)/);
 assert.match(page,/Total Pengeluaran/);
 assert.doesNotMatch(page,/state\.structure\.map/);
 assert.match(css,/e1-structure tfoot/);
});
test('Trend plots only months with source data on a fixed 24jt axis',()=>{
 assert.match(page,/state\.trend\.filter\(function\(x\)\{return x\.hasData\}\)/);
 assert.match(page,/max=24000000/);
 assert.match(page,/Akumulasi dari bulan dengan data tersedia/);
});
test('Details table includes row number and does not fabricate missing source dates',()=>{
 assert.ok(page.includes('<th>No</th><th>Tanggal</th>'));
 assert.match(page,/x\.date\?String\(x\.date\)\.slice\(0,10\):'—'/);
 assert.match(page,/titleCase\(x\.item\)/);
});
test('KPI cards use separate icons and mockup color treatments; month-end filter remains correct',()=>{
 for(const token of ["iconSvg('wallet')","iconSvg('coins')","iconSvg('layers')","iconSvg('bars')"])assert.ok(page.includes(token),token);
 assert.match(css,/e1-kpi-fixed/);
 assert.match(css,/e1-kpi-variable/);
 assert.match(css,/e1-kpi-investment/);
 assert.match(page,/new Date\(Date\.UTC\(\+state\.period\.slice\(0,4\),\+state\.period\.slice\(5,7\),0\)\)/);
});

test('Desktop Pengeluaran layout is compact enough for one 100% zoom view',()=>{
 assert.match(css,/Compact desktop one-view/);
 assert.match(css,/e1-analysis article\{min-height:205px!important/);
 assert.match(css,/e1-kpis article b\{font-size:16px!important/);
 assert.match(css,/max-height:820px/);
 assert.match(css,/e1-table-scroll\{max-height:128px!important/);
 assert.match(page,/expenses-oneview-v1\.css\?v=4/);
});
