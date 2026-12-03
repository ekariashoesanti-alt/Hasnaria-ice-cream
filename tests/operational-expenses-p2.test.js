'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const op=read('operational-v1.js');
const admin=read('administration-v1.js');
const adminCss=read('administration-v1.css');
const analytics=read('administration-analytics-v1.js');
const nav=read('nav-patch.js');

test('P2 Pengeluaran is mounted lazily inside Operasional for owners',()=>{
 assert.match(op,/data-op-action="show-expenses"/);
 assert.match(op,/state\.subtab==='expenses'/);
 assert.match(op,/id="opExpensesHost"/);
 assert.match(op,/function ensureExpenses\(\)/);
 assert.match(op,/window\.__HASNARIA_ADMIN_V2\.mount\(\{hostId:'opExpensesHost'\}\)/);
 assert.ok(op.includes('administration-v1.js?v=20'));
 assert.match(admin,/Rincian Transaksi Pengeluaran/);
 assert.match(admin,/detailTable\(\)/);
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
 assert.ok(op.includes('administration-v1.js?v=20'));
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
 // The report module remains available only through the Operasional Pengeluaran host.
 assert.match(op,/window\.__HASNARIA_ADMIN_V2\.mount\(\{hostId:'opExpensesHost'\}\)/);
});


test('Pengeluaran keeps one analytics dashboard and preserves Excel upload',()=>{
 assert.doesNotMatch(analytics,/class="ad6-kpis"|ANALISIS BIAYA · HASNARIA/);
 assert.match(analytics,/class="ad6-toolbar"/);
 assert.match(analytics,/id="ad6Choose"/);
 assert.match(analytics,/id="ad6Save"/);
 assert.match(analytics,/class="ad6-file-name"/);
 assert.doesNotMatch(analytics,/class="ad6-upload"/);
 assert.match(admin,/actions\.appendChild\(preservedUpload\)/);
 assert.match(admin,/administration-analytics-v1\.css\?v=13/);
 assert.match(admin,/administration-analytics-v1\.js\?v=13/);
 assert.match(analytics,/offline_ops_history/);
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

test('Pengeluaran renders one compact analysis section and keeps upload beside period',()=>{
 const render=admin.slice(admin.indexOf('function render(){'),admin.indexOf('async function loadPeriods()'));
 assert.match(render,/ad5-head-actions/);
 assert.match(render,/ad5-analysis-panel/);
 assert.match(render,/chartMarkup\(\)/);
 assert.match(render,/efficiencyAnalysisMarkup\(\)/);
 assert.match(render,/Rincian Transaksi Pengeluaran/);
 assert.doesNotMatch(render,/ad5-trend-panel|ad5-costmix-panel|ad5-structure-panel/);
 assert.match(adminCss,/\.ad5-analysis-layout\{display:grid/);
 assert.match(analytics,/id="ad6Choose"/);
 assert.match(analytics,/id="ad6Save"/);
});
