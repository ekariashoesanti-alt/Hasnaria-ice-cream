'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync('administration-analytics-v1.js','utf8');
const css=fs.readFileSync('administration-analytics-v1.css','utf8');
const admin=fs.readFileSync('administration-v1.js','utf8');
test('Expense analytics mounts inside the real Pengeluaran tab and cache-refreshes V10 assets',()=>{
 assert.match(admin,/administration-analytics-v1\.js\?v=13/);
 assert.match(admin,/administration-analytics-v1\.css\?v=14/);
 assert.match(js,/HOST='administrasi'/);
 assert.ok(js.includes("document.getElementById('opExpensesHost')||document.getElementById(HOST)"));
 assert.ok(js.includes('p=S.period||sel.value'));
 assert.match(css,/#administrasi/);
 assert.match(css,/#ad5Period\{[^}]*height:32px!important/);
 assert.match(css,/\.ad6-toolbar button\{[^}]*height:32px!important/);
});
test('Expense analytics reads its dedicated operational history, not purchase journals or stock',()=>{
 assert.match(js,/offline_ops_history/);
 assert.match(js,/source_period/);
 assert.doesNotMatch(js,/ui_administration_detail_v1/);
 assert.doesNotMatch(js,/finance_journal_entries|finance_journal_lines|offline_purchase_history/);
});
test('Expense analytics separates fixed, variable and investment costs and builds a 12-period trend',()=>{
 assert.match(js,/return'tetap'/);
 assert.match(js,/return'variabel'/);
 assert.match(js,/kind==='investasi'|'investasi'/);
 assert.match(admin,/for\(var ti=11;ti>=0;ti--\)/);
 assert.match(admin,/function cumulativeTrendMarkup\(\)/);
});
test('Workbook parser uses B OPERASIONAL actual column D and side detail column M',()=>{
 assert.match(js,/B OPERASIONAL/);
 assert.match(js,/amountC=n\(r\[2\]\),amountD=n\(r\[3\]\),actual=amountC\+amountD/);
 assert.match(js,/estimate:0,amount:actual,amountC:amountC,amountD:amountD/);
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
 assert.ok(js.includes("sourceFile='operational-expense-v1:'+p+':'+hash"));
});
test('Upload is isolated from Finance journal and inventory mutations',()=>{
 assert.doesNotMatch(js,/finance_journal_entries|finance_journal_lines|inventory_items|inventory_movements/);
 assert.doesNotMatch(js,/\.from\(['"]expenses['"]\)\.(?:insert|update|upsert|delete)/i);
});
test('Analytics CSS is scoped to the Pengeluaran tab and has no global body selector',()=>{
 assert.match(css,/#administrasi/);
 assert.doesNotMatch(css,/(^|,)\s*body\s*\{/);
});

test('October workbook mapping keeps EST separate and reconciles the actual source amounts',async()=>{
 const vm=require('node:vm');
 const rows=Array.from({length:16},()=>Array(13).fill(null));
 rows[0][10]='PENGELUARAN PROMOSI';
 rows[1]=['NO','JENIS','EST OMSET'];
 rows[2][0]=1;rows[2][1]='BIAYA KARYAWAN';rows[2][2]=0;rows[2][3]=5500000;rows[2][10]=1;rows[2][11]='TENANT AL ABIDIN';rows[2][12]=300000;
 rows[3][0]=2;rows[3][1]='BIAYA SEWA';rows[3][2]=0;rows[3][3]=2100000;rows[3][10]=2;rows[3][11]='ENDORSE MBAK PEB';rows[3][12]=400000;
 rows[4][0]=3;rows[4][1]='LISTRIK & AIR';rows[4][2]=200000;rows[4][3]=300000;rows[4][10]=3;rows[4][11]='SPONSOR SMA 3';rows[4][12]=500000;
 rows[5][0]=4;rows[5][1]='INTERNET';rows[5][3]=33000;rows[5][12]=1200000;
 rows[6][0]=5;rows[6][1]='LANGGANAN MAJOO';rows[6][2]=130000;
 rows[7][0]=6;rows[7][1]='KERTAS PRINT & LAPORAN';
 rows[8][0]=7;rows[8][1]='BIAYA PROMOSI';rows[8][2]=700000;
 rows[9][0]=8;rows[9][1]='BELANJA BAHAN';rows[9][2]=3586234;rows[9][10]='BELANJA INVESTASI';
 rows[10][0]=9;rows[10][1]='BELANJA KEMASAN';rows[10][10]=1;rows[10][11]='PANCI';rows[10][12]=45000;
 rows[11][0]=10;rows[11][1]='LAIN2';rows[11][10]=2;rows[11][11]='MEJA';rows[11][12]=650000;
 rows[12][0]=11;rows[12][1]='BERAS MAKAN SIANG';rows[12][2]=340000;rows[12][12]=695000;
 rows[13][1]='TOTAL';rows[13][2]=4956234;
 const XLSX={read:()=>({SheetNames:['B OPERASIONAL'],Sheets:{'B OPERASIONAL':{}}}),utils:{sheet_to_json:()=>rows}};
 const context={window:{XLSX},XLSX,document:{readyState:'loading',addEventListener:()=>{}},console};
 vm.runInNewContext(js,context);
 const parsed=await context.window.__HASNARIA_ADMIN_ANALYTICS_V1.parseFile({name:'BIAYA OKTOBER 2026.xlsx',arrayBuffer:async()=>new ArrayBuffer(1)});
 const sum=k=>parsed.filter(x=>x.kind===k).reduce((a,x)=>a+x.amount,0);
 assert.equal(parsed.period,'2026-10-01');
 assert.equal(parsed.length,13);
 assert.equal(sum('tetap'),7763000);
 assert.equal(sum('variabel'),6326234);
 assert.equal(sum('investasi'),695000);
 assert.equal(sum('tetap')+sum('variabel')+sum('investasi'),14784234);
 assert.equal(parsed.some(x=>x.label==='BELANJA BAHAN'),true,'Kolom C dan D sama-sama nominal aktual');
 assert.equal(parsed.some(x=>x.label==='BIAYA PROMOSI'),true,'Nominal biaya promosi di kolom C dipertahankan terpisah dari detail promosi kolom M');
});

test('Selected-month composition uses all purchase-expense categories in a pie chart',()=>{
 assert.match(admin,/function chartMarkup\(\)/);
 assert.match(admin,/ui_administration_category_chart_v1/);
 assert.match(admin,/ad5-pie-layout/);
 assert.match(admin,/Komposisi pengeluaran seluruh kategori/);
 assert.doesNotMatch(admin,/ad5-chart-row/);
});
test('Monthly trend is a 12-month cumulative total from the same Pengeluaran source',()=>{
 assert.match(admin,/function cumulativeTrendMarkup\(\)/);
 assert.match(admin,/offline_ops_history/);
 assert.match(admin,/running\+=amount/);
 assert.match(admin,/cumulative:running/);
 assert.match(admin,/function cumulativeTrendMarkup\(\)/);
 assert.match(admin,/Bulan ini:/);
 assert.match(admin,/Kumulatif:/);
 assert.match(admin,/for\(var ti=11;ti>=0;ti--\)/);
});

test('Monthly fixed and variable cost structure uses actual expense detail and renders a 12-month table',()=>{
 assert.match(admin,/function fixedCost\(item,category\)/);
 assert.match(admin,/function monthlyStructureMarkup\(\)/);
 assert.match(admin,/function efficiencyAnalysisMarkup\(\)/);
 assert.match(admin,/S\.monthlyStructure\.push/);
 assert.match(admin,/monthlyStructure\.find/);
 assert.match(admin,/offline_ops_history/);
});

test('October operational workbook history is merged into period options, KPIs, donut, trend and fixed-variable table',()=>{
 const admin=fs.readFileSync('administration-v1.js','utf8');
 assert.match(admin,/offline_ops_history/);
 assert.match(admin,/opsMode/);
 assert.match(admin,/category_label/);
 assert.match(admin,/monthly\[p\]=total/);
 assert.match(admin,/structure\[p\]=\{period:p,fixed:0,variable:0\}/);
 assert.match(admin,/S\.overview=\{admin_amount:total/);
 assert.match(admin,/S\.periods=Object\.keys\(seen\)\.sort\(\)\.reverse\(\)/);
});

test('Pengeluaran presents one combined analysis panel instead of repeated trend and cost panels',()=>{
 const render=admin.slice(admin.indexOf('function render(){'),admin.indexOf('async function loadPeriods()'));
 assert.match(render,/ad5-analysis-panel/);
 assert.match(render,/chartMarkup\(\)/);
 assert.match(render,/efficiencyAnalysisMarkup\(\)/);
 assert.doesNotMatch(render,/ad5-trend-panel|ad5-costmix-panel|ad5-structure-panel/);
 assert.match(fs.readFileSync('administration-v1.css','utf8'),/ad5-analysis-layout/);
});
test('Pengeluaran replaces the monthly table with an expense efficiency analysis',()=>{
 assert.match(admin,/function efficiencyAnalysisMarkup\(\)/);
 assert.match(admin,/Struktur & Efisiensi Biaya/);
 assert.match(admin,/Kontributor biaya terbesar/);
 assert.doesNotMatch(admin,/Struktur Biaya Bulanan/);
 assert.match(css,/ad5-efficiency-metrics/);
});

test('Pengeluaran keeps last successful data when a period refresh fails',()=>{
 assert.match(admin,/function rememberGood\(\)/);
 assert.match(admin,/function restoreGood\(\)/);
 assert.match(admin,/Data terakhir yang berhasil dimuat tetap ditampilkan/);
 assert.match(admin,/if\(S\.dataPeriod&&S\.period&&S\.dataPeriod===S\.period&&S\.periods\.length&&!\(o&&o\.force\)\)/);
 assert.match(admin,/administration-oneview-v1\.css\?v=3/);
 const operational=fs.readFileSync('operational-v1.js','utf8');
 assert.match(operational,/expenses-oneview-v1\.js\?v=5/);
 assert.match(operational,/__HASNARIA_EXPENSES_ONEVIEW\.mount/);
 assert.doesNotMatch(operational,/administration-v1\.js\?v=20/);
});


test('Admin report rerender preserves the live upload toolbar beside the period selector',()=>{
 assert.match(admin,/var preservedUpload=h\.querySelector\('\.ad6-wrap'\)/);
 assert.match(admin,/actions\.appendChild\(preservedUpload\)/);
});
test('Pengeluaran renders the full transaction detail table inline below analytics',()=>{
 assert.match(admin,/Rincian Transaksi Pengeluaran/);
 assert.match(admin,/detailTable\(\)/);
 assert.doesNotMatch(admin,/Detail transaksi tidak memenuhi halaman utama/);
 assert.doesNotMatch(admin.slice(admin.indexOf('function render(){'),admin.indexOf('async function loadPeriods')),/data-ad5-detail/);
 assert.match(css,/ad5-detail-panel/);
});

test('Historical expenses table feeds period dropdown, KPI, category chart, monthly trend, structure and detail',()=>{
 assert.match(admin,/from\('expenses'\)\.select\('expense_date,category,amount,notes,status'\)/);
 assert.match(admin,/select\('expense_date'\)/);
 assert.match(admin,/expenseCategoryLabel/);
 assert.match(admin,/expenseByPeriod/);
 assert.match(admin,/S\.chart=Object\.keys\(catMap\)/);
 assert.match(admin,/currentExpense\.amount/);
 assert.match(admin,/source_section:'Pengeluaran'/);
 assert.match(admin,/monthEnd/);
});
test('Pengeluaran keeps one combined analysis panel with composition and efficiency detail',()=>{
 const render=admin.slice(admin.indexOf('function render(){'),admin.indexOf('async function loadPeriods()'));
 assert.match(render,/Komposisi Pengeluaran/);
 assert.match(render,/Struktur & Efisiensi Biaya/);
 assert.match(render,/ad5-analysis-panel/);
 assert.match(render,/ad5-detail-panel/);
 assert.doesNotMatch(render,/ad5-trend-panel|ad5-costmix-panel|ad5-structure-panel/);
});
test('Pengeluaran period dropdown falls back to source tables when catalog RPC fails',()=>{
 assert.match(admin,/var base=\[\],q=null;try\{q=await db\(\)\.rpc\('get_ui_period_catalog_fast_v1'/);
 assert.match(admin,/if\(q&&!q\.error&&Array\.isArray\(q\.data\)\)base=q\.data/);
 assert.match(admin,/from\('offline_ops_history'\)\.select\('source_period'\)/);
 assert.match(admin,/from\('expenses'\)\.select\('expense_date'\)/);
 assert.match(admin,/Object\.keys\(seen\)\.sort\(\)\.reverse\(\)/);
});
