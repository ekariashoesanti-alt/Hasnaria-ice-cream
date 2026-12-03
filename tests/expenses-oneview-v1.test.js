'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const page=fs.readFileSync('expenses-oneview-v1.js','utf8');
const css=fs.readFileSync('expenses-oneview-v1.css','utf8');
const operational=fs.readFileSync('operational-v1.js','utf8');
test('Pengeluaran tab mounts the independent one-view page, not the legacy administration renderer',()=>{
 assert.match(operational,/expenses-oneview-v1\.js\?v=3/);
 assert.match(operational,/__HASNARIA_EXPENSES_ONEVIEW\.mount/);
 assert.doesNotMatch(operational,/administration-v1\.js\?v=20/);
});
test('Independent page renders the agreed four sections and compact one-view KPI row',()=>{
 for(const label of ['01. Komposisi Pengeluaran','02. Tren Pengeluaran (Akumulasi 12 Bulan)','03. Struktur Biaya Periode','04. Rincian Transaksi Pengeluaran'])assert.ok(page.includes(label),label);
 assert.match(page,/e1-kpis/);
 assert.match(page,/e1-analysis/);
 assert.match(css,/grid-template-columns:1\.12fr 1\.12fr \.9fr/);
});
test('Independent page reads the operational history and historical expense fallback without changing finance or inventory',()=>{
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
test('Dashboard distinguishes fixed, variable and investment costs and keeps historical no-data months distinct',()=>{
 assert.match(page,/fixed:0,variable:0,investment:0,total:0/);
 assert.match(page,/function pie\(a\)/);\n assert.match(page,/Lainnya/);
 assert.match(page,/hasData:has/);
 assert.match(page,/Bulan tanpa data tidak dianggap nol/);
});

test('October workbook categories are grouped into the agreed seven legend groups and structure is a compact period summary',()=>{
 assert.match(page,/function categoryOf\(item,raw\)/);
 assert.match(page,/Karyawan/);
 assert.match(page,/Bahan Baku/);
 assert.match(page,/Investasi/);
 assert.match(page,/function structureMarkup\(\)/);
 assert.match(page,/Fix Cost/);
 assert.match(page,/Variable Cost/);
 assert.match(page,/investment/);
});
test('Month-end query uses the actual last calendar day and legend avoids inline style attributes',()=>{
 assert.match(page,/new Date\(Date\.UTC\(\+state\.period\.slice\(0,4\),\+state\.period\.slice\(5,7\),0\)\)/);
 assert.doesNotMatch(page,/style="background:/);
 assert.match(css,/e1-color-0/);
});

test('Mockup uses icon-led colored KPI cards, percentage legend, compact structure and numbered detail rows',()=>{
 for(const token of ['iconSvg(\'wallet\')','iconSvg(\'coins\')','iconSvg(\'layers\')','iconSvg(\'bars\')','pct(x[1],sum)','<th>No</th>','<th>Tanggal</th>'])assert.ok(page.includes(token),token);
 assert.match(page,/Komponen<\\/th><th>Nilai<\\/th><th>% Total/);
 assert.match(page,/Total Pengeluaran/);
 assert.match(css,/e1-kpi-fixed/);
 assert.match(css,/e1-kpi-variable/);
 assert.match(css,/e1-kpi-investment/);
});
test('Trend plots only months with source data and does not invent intermediate monthly values',()=>{
 assert.match(page,/state\.trend\.filter\(function\(x\)\{return x\.hasData\}\)/);
 assert.match(page,/max=24000000/);
});
