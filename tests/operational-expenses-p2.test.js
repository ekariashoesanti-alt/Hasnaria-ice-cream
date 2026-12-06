'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const op=read('operational-v1.js');
const admin=read('administration-v1.js');
const oneview=read('expenses-oneview-v1.js');
const adminCss=read('administration-v1.css');
const analytics=read('administration-analytics-v1.js');
const nav=read('nav-patch.js');

test('P2 Pengeluaran is mounted lazily inside Operasional for owners',()=>{
 assert.match(op,/data-op-action="show-expenses"/);
 assert.match(op,/state\.subtab==='expenses'/);
 assert.match(op,/id="opExpensesHost"/);
 assert.match(op,/function ensureExpenses\(\)/);
 assert.match(op,/window\.__HASNARIA_EXPENSES_ONEVIEW\.mount\(\{hostId:'opExpensesHost'\}\)/);
 assert.ok(op.includes('expenses-oneview-v1.js?v=6'));
 assert.match(oneview,/04\. Rincian Transaksi Pengeluaran/);
 assert.match(oneview,/detailsMarkup\(\)/);
 assert.doesNotMatch(admin,/Detail transaksi tidak memenuhi halaman utama/);
 assert.doesNotMatch(admin.slice(admin.indexOf('function render(){'),admin.indexOf('async function loadPeriods')),/data-ad5-detail/);
 assert.match(op,/if\(!isOwner\(\)\|\|!active\(\)\|\|state\.subtab!=='expenses'\)return/);
});

test('Administration report supports the new host and preserves the legacy host',()=>{
 assert.match(admin,/hostId:'administrasi'/);
 assert.match(admin,/function getHost\(\)\{return document\.getElementById\(S\.hostId\|\|'administrasi'\)\}/);
 assert.match(admin,/S\.hostId=o&&o\.hostId\?String\(o\.hostId\):'administrasi'/);
 assert.match(admin,/ui_administration_overview_v1/);
 assert.match(admin,/ui_administration_category_chart_v1/);
 assert.match(admin,/from\('offline_ops_history'\)/);
 assert.match(admin,/from\('expenses'\)/);
 assert.match(admin,/get_ui_period_catalog_fast_v1/);
 assert.match(adminCss,/:is\(#administrasi, #opExpensesHost\)/);
 assert.match(admin,/administration-v1\.css\?v=6/);
 assert.ok(!read('owner-shell-guard.js').includes('administration-v1.js?v=14'));
 assert.ok(op.includes('expenses-oneview-v1.js?v=6'));
 assert.doesNotMatch(op,/administration-v1\.js\?v=20/);
 assert.doesNotMatch(admin,/\.from\([^)]*\)\.(?:insert|update|upsert|delete)\s*\(/i);
 assert.doesNotMatch(admin,/\.rpc\(['"](?:create|update|delete|post)_/i);
});

test('P3 navigation label does not expose standalone Administrasi tab',()=>{
 assert.match(nav,/var LABELS = \{[^}]*ops: 'Keuangan'/);
 assert.doesNotMatch(nav,/administrasi:\s*'Administrasi'/);
 assert.match(nav,/else if\(b\.id!=='userSettingsTab'\)b\.style\.display='none'/);
});

test('Legacy standalone Administrasi tab is not recreated by Owner shell',()=>{
 const shell=read('owner-shell-guard.js');
 assert.doesNotMatch(shell,/data-tab="administrasi"/);
 assert.doesNotMatch(shell,/id='administrasi'/);
 assert.doesNotMatch(shell,/state\.active==='administrasi'/);
 assert.doesNotMatch(shell,/ensureAdministration|mountAdministration|adminRuntime/);
 assert.match(shell,/OWNER_TABS=\['dashboard','sales','pembelian','stok','operasional','ops','notifikasi'\]/);
 // The new standalone report module is available only through the Operasional Pengeluaran host.
 assert.match(op,/window\.__HASNARIA_EXPENSES_ONEVIEW\.mount\(\{hostId:'opExpensesHost'\}\)/);
});


test('Independent Pengeluaran page preserves Excel upload and owner-only persistence',()=>{
 assert.match(oneview,/id="e1File"/);
 assert.match(oneview,/id="e1Choose"/);
 assert.match(oneview,/id="e1Save"/);
 assert.match(oneview,/function parseFile\(file\)/);
 assert.match(oneview,/offline_ops_history/);
 assert.match(oneview,/onConflict:'brand_id,source_file,section,item_name'/);
 assert.match(oneview,/Akses simpan hanya tersedia untuk Owner/);
});

test('Pengeluaran initial mount must load periods when both period states start empty',()=>{
 const mount=admin.slice(admin.indexOf('async function mount(o)'),admin.indexOf('function canSyncReport'));
 assert.ok(mount.includes("if(S.dataPeriod&&S.period&&S.dataPeriod===S.period&&S.periods.length&&!(o&&o.force)){render();return}"));
 assert.ok(!mount.includes("if(S.dataPeriod===S.period&&"));
});

test('Pengeluaran loads actual period catalog and falls back to latest available source period',()=>{
 assert.match(admin,/if\(!S\.periods\.length\|\|force\)await loadPeriods\(\)/);
 assert.match(admin,/else S\.period=S\.periods\.length\?key\(S\.periods\[0\]\.period_start\|\|S\.periods\[0\]\.period_key\):''/);
 assert.doesNotMatch(admin,/if\(S\.period&&!S\.periods\.length\)S\.periods=\[\{period_start:S\.period\+'-01'\}\]/);
});


test('Pengeluaran uses one document-flow renderer without legacy modal or fixed-height clipping',()=>{
 assert.doesNotMatch(admin,/function modalMarkup\(\)|data-ad5-close|async function loadDetail\(\)/);
 assert.doesNotMatch(admin,/detailOpen|detailLoading|detailError/);
 assert.match(admin,/Rincian Transaksi Pengeluaran/);
 assert.match(admin,/function bind\(h\)\{\s*h\.onchange/);
 assert.doesNotMatch(adminCss,/ONE VIEW 100%|height:min\(590px|height:min\(680px/);
 assert.match(adminCss,/\.ad5-shell\{[\s\S]*?height:auto!important[\s\S]*?overflow:visible!important/);
 assert.match(adminCss,/\.ad5-table-wrap\{[\s\S]*?max-height:none!important/);
});

test('Independent Pengeluaran page renders the complete one-view and keeps upload beside period',()=>{
 assert.match(oneview,/e1-controls/);
 assert.match(oneview,/e1-analysis/);
 assert.match(oneview,/01\. Komposisi Pengeluaran/);
 assert.match(oneview,/02\. Tren Pengeluaran \(Akumulasi 12 Bulan\)/);
 assert.match(oneview,/03\. Struktur Biaya Periode/);
 assert.match(oneview,/04\. Rincian Transaksi Pengeluaran/);
 assert.match(oneview,/id="e1Choose"/);
 assert.match(oneview,/id="e1Save"/);
});


test('Pengeluaran parallelizes independent database reads and caches subtab data briefly',()=>{
 assert.match(oneview,/Promise\.all\(\[d\.from\('offline_ops_history'\)[\s\S]*d\.from\('expenses'\)/);
 assert.match(oneview,/Date\.now\(\)-state\.loadedAt<45000/);
 assert.match(oneview,/load\(true,false\)/);
 assert.match(oneview,/refresh:function\(\)\{load\(true,true\)\}/);
 assert.match(oneview,/state\.loaded=true;state\.loadedAt=Date\.now\(\)/);
});
