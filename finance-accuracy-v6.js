(function(){
'use strict';
if(window.__HASNARIA_FINANCE_ACCURACY_V6)return;
window.__HASNARIA_FINANCE_ACCURACY_V6=true;
window.__HASNARIA_FINANCE_ACCURACY_V5=true;

var BRAND='a36d4b4f-3ccc-4a78-8aeb-b868f0407ea4';
var db=null;
var detailRequests={};
var sourceDirty=false;var state={pack:null,detail:null,alerts:[],period:'',page:'control',view:'income',reportPage:1,loading:false,message:'',synced:{},detailRows:{},seq:0,syncing:false,management:[],managementError:'',budgets:[]};
var MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function n(v){v=Number(v);return isFinite(v)?v:0}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){if(v==null||v==='')return'—';var x=n(v),a=Math.abs(x);if(a>=1e9)return'Rp '+(x/1e9).toLocaleString('id-ID',{maximumFractionDigits:2})+' M';if(a>=1e6)return'Rp '+(x/1e6).toLocaleString('id-ID',{maximumFractionDigits:2})+' jt';if(a>=1e3)return'Rp '+(x/1e3).toLocaleString('id-ID',{maximumFractionDigits:0})+' rb';return'Rp '+x.toLocaleString('id-ID',{maximumFractionDigits:0})}
function pct(v){return v==null||!isFinite(Number(v))?'—':Number(v).toLocaleString('id-ID',{maximumFractionDigits:1})+'%'}
function periodKey(v){var s=String(v||'');return /^\d{4}-\d{2}/.test(s)?s.slice(0,7)+'-01':''}
function monthLabel(v){var p=periodKey(v);if(!p)return'—';return MONTHS[Number(p.slice(5,7))-1]+' '+p.slice(0,4)}
function dateLabel(v){var s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}/.test(s))return'—';return s.slice(8,10)+' '+MONTHS[Number(s.slice(5,7))-1].slice(0,3)+' '+s.slice(0,4)}
function monthEnd(p){p=periodKey(p);var y=+p.slice(0,4),m=+p.slice(5,7);var d=new Date(Date.UTC(y,m,0));return d.toISOString().slice(0,10)}
function getHost(){return document.getElementById('ops')}
function currentPeriodMeta(){var a=(state.pack&&state.pack.periods)||[];return a.find(function(x){return periodKey(x.period_month)===state.period})||null}

function ensureCss(){
  if(!document.getElementById('hasnaria-finance-stock-v2-css')){var l=document.createElement('link');l.id='hasnaria-finance-stock-v2-css';l.rel='stylesheet';l.href='/finance-stock-v2.css?v=13';document.head.appendChild(l)}
}

function ensureRoot(){var h=getHost();if(!h||h.classList.contains('hidden'))return null;var r=h.querySelector('[data-finance-v6="1"]');if(r)return r;var boot=h.querySelector('[data-finance-boot="1"]');if(boot){boot.className='fsv2-shell finv7-root';boot.removeAttribute('data-finance-boot');boot.setAttribute('data-finance-v6','1');boot.innerHTML='<div class="fsv2-report finv7-loading-panel"><span class="finv7-spinner"></span></div>';return boot}h.innerHTML='<div class="fsv2-shell finv7-root" data-finance-v6="1"><div class="fsv2-report finv7-loading-panel"><span class="finv7-spinner"></span></div></div>';return h.querySelector('[data-finance-v6="1"]')}
function waitReady(){return new Promise(function(resolve,reject){var i=0;(function tick(){db=db||window.__HASNARIA_DB;var c=window.__HASNARIA_CONTEXT;if(db&&c&&c.role==='owner')return resolve(db);if(i++>60)return reject(new Error('Database / sesi Owner belum siap'));setTimeout(tick,100)})()})}

async function fetchPack(){if(state.pack)return state.pack;await waitReady();var r=await db.rpc('get_finance_reporting_pack_v1',{p_brand:BRAND});if(r.error)throw r.error;state.pack=r.data||{periods:[],income:[],position:[],notes:[]};var ps=(state.pack.periods||[]).map(function(x){return periodKey(x.period_month)}).filter(Boolean);if(!state.period||ps.indexOf(state.period)<0)state.period=ps[ps.length-1]||'';return state.pack}
async function fetchManagement(){
 state.managementError='';
 await waitReady();
 var selected=periodKey(state.period);
 if(!selected)throw new Error('Periode laporan belum dipilih.');
 var endDate=new Date(selected+'T00:00:00Z');
 endDate.setUTCMonth(endDate.getUTCMonth()-5);
 var fromPeriod=endDate.toISOString().slice(0,7)+'-01';
 var endExclusive=new Date(selected+'T00:00:00Z');endExclusive.setUTCMonth(endExclusive.getUTCMonth()+1);
 var untilPeriod=endExclusive.toISOString().slice(0,10);
 // Keep purchase bridge reads to the selected month only. The bridge is a
 // derived view with correlated mapping lookups; six months plus an OR over
 // purchase_date/source_period exceeds the API statement timeout. Cashflow
 // history remains a separate, indexed monthly summary read.
 var reads=await Promise.allSettled([
  db.from('owner_cashflow_monthly').select('month,sales_revenue,known_cash_in,known_cash_out,net_known_cash_movement,credit_or_mixed_purchase,payment_method_unknown,financing_payment_candidate,unclassified_purchase_amount,cashflow_data_status').eq('brand_id',BRAND).gte('month',fromPeriod).lt('month',untilPeriod).order('month',{ascending:true}),
  db.from('purchase_inventory_bridge').select('id,purchase_date,source_period,total_amount,mapping_status').eq('brand_id',BRAND).gte('purchase_date',selected).lt('purchase_date',untilPeriod).gt('total_amount',0),
  db.from('financing_payment_resolutions').select('cash_date,cash_amount,resolution,source_history_id').eq('brand_id',BRAND).eq('resolution','cash_paid').gte('cash_date',fromPeriod).lt('cash_date',untilPeriod),
  db.from('finance_accounts').select('code,account_type').eq('brand_id',BRAND).eq('active',true)
 ]);
 function result(i,label){var x=reads[i];if(x.status!=='fulfilled')return{data:[],error:label+': '+String(x.reason&&x.reason.message||x.reason||'request gagal')};if(x.value.error)return{data:[],error:label+': '+String(x.value.error.message||x.value.error.code||'query gagal')};return{data:x.value.data||[],error:''}}
 var cash=result(0,'Arus kas'),purchaseRows=result(1,'Pembelian'),financing=result(2,'Pembiayaan'),accounts=result(3,'Master akun');
 var accountTypes={};(accounts.data||[]).forEach(function(x){accountTypes[String(x.code)]=x.account_type});
 var extraCodes=(accounts.data||[]).filter(function(x){return x.account_type==='REVENUE'&&String(x.code)!=='4000'||String(x.code)==='6400'||String(x.code)==='6500'}).map(function(x){return String(x.code)});
 var journal={data:[],error:''};
 if(extraCodes.length){
  try{
   var jr=await db.from('finance_journal_entries').select('period_month,finance_journal_lines!inner(account_code,debit,credit)').eq('brand_id',BRAND).gte('period_month',fromPeriod).lt('period_month',untilPeriod).neq('status','void').not('source_type','in','("purchase","purchase_expense","sale_cogs")').in('finance_journal_lines.account_code',extraCodes);
   if(jr.error)journal.error='Jurnal: '+String(jr.error.message||jr.error.code||'query gagal');
   else journal.data=jr.data||[];
  }catch(e){journal.error='Jurnal: '+String(e&&e.message||e||'request gagal')}
 }
 var byMonth={};
 function monthRow(k){if(!byMonth[k])byMonth[k]={month:k,sales_revenue:0,other_income:0,total_purchase_expense:0,finance_expense:0,tax_expense:0,profit_after_tax:0};return byMonth[k]}
 (cash.data||[]).forEach(function(x){
  var k=periodKey(x.month);if(!k)return;
  var row=monthRow(k);row.sales_revenue=n(x.sales_revenue);
  row.known_cash_in=n(x.known_cash_in);row.known_cash_out=n(x.known_cash_out);
  row.net_known_cash_movement=n(x.net_known_cash_movement);
  row.cashflow_data_status=x.cashflow_data_status||'partial';
  row.credit_or_mixed_purchase=n(x.credit_or_mixed_purchase);
  row.payment_method_unknown=n(x.payment_method_unknown);
  row.financing_payment_candidate=n(x.financing_payment_candidate);
  row.unclassified_purchase_amount=n(x.unclassified_purchase_amount);
  row.cashflow_source_present=true;
 });
 (purchaseRows.data||[]).forEach(function(x){
  if(x.mapping_status==='payment_candidate'){
   var fundingMonth=periodKey(x.source_period);if(fundingMonth)monthRow(fundingMonth).financing_payment_candidate+=n(x.total_amount);
   return;
  }
  if(x.mapping_status==='excluded')return;
  var k=periodKey(x.purchase_date||x.source_period);if(!k)return;
  var row=monthRow(k);row.total_purchase_expense+=n(x.total_amount);row.purchase_source_present=true;
 });
 (financing.data||[]).forEach(function(x){
  var k=periodKey(x.cash_date);if(!k)return;
  var row=monthRow(k);row.known_cash_out+=n(x.cash_amount);row.net_known_cash_movement=row.known_cash_in-row.known_cash_out;
  row.financing_cash_paid=(row.financing_cash_paid||0)+n(x.cash_amount);
 });
 (journal.data||[]).forEach(function(x){
  var k=periodKey(x.period_month);if(!k)return;
  var row=monthRow(k),lines=x.finance_journal_lines||[];
  lines.forEach(function(line){
   var code=String(line.account_code),type=accountTypes[code],debit=n(line.debit),credit=n(line.credit);
   if(type==='REVENUE'&&code!=='4000')row.other_income+=credit-debit;
   if(code==='6400')row.finance_expense+=debit-credit;
   if(code==='6500')row.tax_expense+=debit-credit;
  });
  row.journal_source_present=true;
 });
 Object.keys(byMonth).forEach(function(k){
  var row=byMonth[k];
  row.profit_after_tax=row.sales_revenue+row.other_income-row.total_purchase_expense-row.finance_expense-row.tax_expense;
  row.income_source_present=!!(row.cashflow_source_present||row.purchase_source_present||row.journal_source_present);
  if(row.financing_payment_candidate>0||row.payment_method_unknown>0||row.unclassified_purchase_amount>0)row.cashflow_data_status='partial';
  if(cash.error||purchaseRows.error||financing.error||accounts.error||journal.error)row.cashflow_data_status='partial';
 });
 state.management=Object.keys(byMonth).sort().reverse().map(function(k){return byMonth[k]});
 var selectedRow=state.management.find(function(x){return periodKey(x.month)===selected});
 var errors=[cash.error,purchaseRows.error,financing.error,accounts.error,journal.error].filter(Boolean);
 state.managementError=errors.join(' · ');
 if(!selectedRow||!selectedRow.income_source_present){
  throw new Error('Data '+monthLabel(selected)+' belum dapat dibaca dari tabel sumber. '+(errors.join(' · ')||'Tidak ada baris pada sumber kas, pembelian, dan jurnal.') );
 }
 return state.management;
}
async function fetchBudgets(){await waitReady();var r=await db.from('budget_vs_actual').select('*').eq('brand_id',BRAND).order('period_start',{ascending:false}).limit(100);if(r.error)throw r.error;state.budgets=r.data||[];return state.budgets}
async function fetchAlerts(){if(state.alerts&&state.alerts.length)return state.alerts;await waitReady();var r=await db.from('ui_finance_alerts').select('*').order('sort_order',{ascending:true});if(r.error)throw r.error;state.alerts=r.data||[];return state.alerts}
async function requestPeriodPack(period){if(detailRequests[period])return detailRequests[period];detailRequests[period]=(async function(){await waitReady();var r=await db.rpc('get_finance_period_pack_v1',{p_brand:BRAND,p_period:period});if(r.error&&(/statement timeout|canceling statement|57014/i.test(String(r.error.message||r.error.code||r.error)))){await new Promise(function(resolve){setTimeout(resolve,350)});r=await db.rpc('get_finance_period_pack_v1',{p_brand:BRAND,p_period:period})}if(r.error)throw r.error;return r.data||null})().finally(function(){delete detailRequests[period]});return detailRequests[period]}
function aggregateTrialBalance(rows,period){var a=(rows||[]).filter(function(x){return periodKey(x.period_month)===period});var sum=function(fn){return a.reduce(function(t,x){return t+n(fn(x))},0)};var revenue=sum(function(x){return x.account_type==='REVENUE'?n(x.period_credit)-n(x.period_debit):0});var sales=sum(function(x){return x.account_code==='4000'?n(x.period_credit)-n(x.period_debit):0});var cogs=sum(function(x){return x.account_type==='COGS'?n(x.period_debit)-n(x.period_credit):0});var operating=sum(function(x){return x.account_type==='EXPENSE'&&x.account_code!=='6400'&&x.account_code!=='6500'?n(x.period_debit)-n(x.period_credit):0});var finance=sum(function(x){return x.account_code==='6400'?n(x.period_debit)-n(x.period_credit):0});var tax=sum(function(x){return x.account_code==='6500'?n(x.period_debit)-n(x.period_credit):0});var assets=sum(function(x){return x.account_type==='ASSET'?n(x.ending_balance):0});var liabilities=sum(function(x){return x.account_type==='LIABILITY'?n(x.ending_balance):0});var contributed=sum(function(x){return x.account_type==='EQUITY'?n(x.ending_balance):0});var accumulated=sum(function(x){return x.account_type==='REVENUE'?n(x.ending_balance):0})-sum(function(x){return x.account_type==='COGS'||x.account_type==='EXPENSE'?n(x.ending_balance):0});var equity=contributed+accumulated;var byCode=a.slice().sort(function(x,y){return String(x.account_code).localeCompare(String(y.account_code))});return{rows:a,income:{brand_id:BRAND,period_month:period,revenue_sales:sales,other_income:revenue-sales,cogs:cogs,operating_expense:operating,finance_expense:finance,tax_expense:tax,gross_profit:revenue-cogs,profit_before_tax:revenue-cogs-operating-finance,profit_after_tax:revenue-cogs-operating-finance-tax,cogs_coverage_pct:0,cogs_ready:false,profit_basis_ready:true},position:{brand_id:BRAND,period_month:period,total_assets:assets,total_liabilities:liabilities,contributed_equity:contributed,retained_earnings_derived:accumulated,total_equity:equity,liabilities_and_equity:liabilities+equity,balance_delta:assets-liabilities-equity},lines:byCode.map(function(x){return Object.assign({},x,{section:x.account_type==='ASSET'?'ASET':x.account_type==='LIABILITY'?'LIABILITAS':x.account_type==='EQUITY'?'EKUITAS':'HASIL_PERIODE',section_order:x.account_type==='ASSET'?1:x.account_type==='LIABILITY'?2:x.account_type==='EQUITY'?3:4})})}}
async function fetchDetailFallback(period,reason){await waitReady();var ps=(state.pack&&state.pack.periods||[]).map(function(x){return periodKey(x.period_month)}).filter(function(x){return x&&x<period}).sort();var previous=ps.length?ps[ps.length-1]:null;var periods=previous?[period,previous]:[period];var reads=await Promise.all(periods.map(function(p){return db.from('finance_trial_balance_monthly_v1').select('*').eq('brand_id',BRAND).eq('period_month',p)}));reads.forEach(function(q){if(q.error)throw q.error});var rows=reads.reduce(function(a,q){return a.concat(q.data||[])},[]);if(!rows.some(function(x){return periodKey(x.period_month)===period}))throw new Error('Ledger periode '+monthLabel(period)+' tidak memiliki baris untuk ditampilkan');var cur=aggregateTrialBalance(rows,period),prev=previous?aggregateTrialBalance(rows,previous):null;var readiness={period_month:period,period_status:(currentPeriodMeta()||{}).period_status||'open',ready_to_close:false,blockers:'Status review periode perlu diverifikasi dari kontrol akuntansi',balance_delta:Math.abs(cur.position.balance_delta),cogs_coverage_pct:0};try{var pr=await db.from('finance_p4_period_readiness_v1').select('*').eq('brand_id',BRAND).eq('period_month',period).limit(1);if(!pr.error&&pr.data&&pr.data[0]){var p=pr.data[0];readiness=Object.assign(readiness,p,{ready_to_close:false,blockers:p.p4_blockers||readiness.blockers,period_status:readiness.period_status})}}catch(_){}state.message='';return{period:period,previous_period:previous,income_current:cur.income,income_previous:prev&&prev.income,position_current:cur.position,position_previous:prev&&prev.position,position_lines_current:cur.lines,position_lines_previous:prev?prev.lines:[],trial_balance:cur.rows,readiness:readiness,notes:{framework_label:'Format mengacu SAK EMKM - internal, belum pernyataan kepatuhan',basis:'Pembacaan langsung dari ledger jurnal double-entry',currency:'IDR',comparative_required:true,hpp_status:'belum final; HPP belum terverifikasi',cogs_coverage_pct:0,blockers:readiness.blockers},fallback_reason:String(reason&&reason.message||reason||'RPC tidak mengembalikan data')}}
async function fetchDetail(){var selected=state.period||periodKey(document.getElementById('financeV6Period')&&document.getElementById('financeV6Period').value);if(!selected)return null;state.period=selected;if(state.detail&&periodKey(state.detail.period||state.period)===state.period)return state.detail;try{state.detail=await requestPeriodPack(state.period);if(!state.detail||!state.detail.income_current||!state.detail.position_current)throw new Error('RPC laporan mengembalikan payload kosong atau tidak lengkap')}catch(e){state.detail=await fetchDetailFallback(state.period,e)}state.detailRows={};return state.detail}
async function syncSelected(force){var m=currentPeriodMeta();if(!m||m.period_status==='closed'||!state.period)return false;if(!force&&state.synced[state.period]&&Date.now()-state.synced[state.period]<60000)return false;var r=await db.rpc('rebuild_finance_journal_v1',{p_from:state.period,p_to:monthEnd(state.period)});if(r.error)throw r.error;state.synced[state.period]=Date.now();if(window.__HASNARIA_DATA_SYNC)window.__HASNARIA_DATA_SYNC.notify('finance-rebuilt');return true}

function readinessMarkup(r){r=r||{};var cov=n(r.cogs_coverage_pct),ready=!!r.ready_to_close;return '<div class="finv7-health">'+
 '<span class="'+(cov>=99.99?'':'bad')+'">Coverage HPP <b>'+pct(cov)+'</b></span>'+
 '<span class="'+(n(r.tender_unclassified_delta)<.01?'':'warn')+'">Tender unresolved <b>'+money(r.tender_unclassified_delta||0)+'</b></span>'+
 '<span class="'+(n(r.provisional_entries)===0?'':'warn')+'">Jurnal provisional <b>'+n(r.provisional_entries).toLocaleString('id-ID')+'</b></span>'+
 '<span class="'+(n(r.unclassified_purchase_rows)===0?'':'warn')+'">Pembelian belum klasifikasi <b>'+n(r.unclassified_purchase_rows).toLocaleString('id-ID')+'</b></span>'+
 '<span class="'+(n(r.balance_delta)<.01?'':'bad')+'">Balance delta <b>'+money(r.balance_delta||0)+'</b></span>'+
 '<span class="'+(ready?'':'warn')+'">Close readiness <b>'+(ready?'READY':'BLOCKED')+'</b></span></div>'}
function valueCell(v,neg){return'<strong class="'+(neg&&n(v)<0?'finv7-neg':'')+'">'+money(v)+'</strong>'}
function finalCell(v,ready){return ready?valueCell(v,true):'<strong class="finv7-muted">Belum final</strong>'}
function row(label,cur,prev,cls){return'<div class="finv7-row '+(cls||'')+'"><span>'+esc(label)+'</span>'+cur+prev+'</div>'}

function paginateReportRows(items,view,pageSize){
 var all=items||[],size=pageSize||8,chunks=[],chunk=[];
 all.forEach(function(item){
  if(chunk.length>=size||(item&&item.section&&chunk.length===size-1)){chunks.push(chunk);chunk=[]}
  chunk.push(item);
 });
 if(chunk.length)chunks.push(chunk);
 if(!chunks.length)chunks=[[]];
 var total=chunks.length,page=Math.max(1,Math.min(total,Number(state.reportPage)||1));
 state.reportPage=page;
 var visible=chunks[page-1]||[],html=visible.map(function(x){return x&&x.section?'<div class="finv7-section">'+esc(x.section)+'</div>':(typeof x==='string'?x:x.html||'')}).join('');
 var start=chunks.slice(0,page-1).reduce(function(sum,x){return sum+x.length},0),end=start+visible.length;
 var nav=total>1?'<nav class="finv7-report-pagination" aria-label="Halaman rincian laporan"><span>Item '+(start+1)+'–'+end+' dari '+all.length+'</span><div><button type="button" data-fin-report-page="'+Math.max(1,page-1)+'" '+(page<=1?'disabled':'')+'>‹ Sebelumnya</button><b>Halaman '+page+' / '+total+'</b><button type="button" data-fin-report-page="'+Math.min(total,page+1)+'" '+(page>=total?'disabled':'')+'>Berikutnya ›</button></div></nav>':'';
 return html+nav;
}
function renderIncome(d){
 var c=(d&&d.income_current)||{},p=(d&&d.income_previous)||{},cr=!!c.cogs_ready,pr=!!p.cogs_ready,profitReady=cr||!!c.profit_basis_ready,prevProfitReady=pr||!!p.profit_basis_ready;
 var curRev=n(c.revenue_sales)+n(c.other_income),prevRev=n(p.revenue_sales)+n(p.other_income);
 var rows=[
  row('Pendapatan Penjualan',valueCell(c.revenue_sales),valueCell(p.revenue_sales)),
  row('Pendapatan Lain-lain',valueCell(c.other_income),valueCell(p.other_income)),
  row('Jumlah Pendapatan',valueCell(curRev),valueCell(prevRev),'sub'),
  row('Harga Pokok Penjualan',cr?valueCell(-n(c.cogs)):'<strong class="finv7-muted">Belum final</strong>',pr?valueCell(-n(p.cogs)):'<strong class="finv7-muted">Belum final</strong>'),
  row('Laba Kotor',finalCell(c.gross_profit,cr),finalCell(p.gross_profit,pr),'sub'),
  row('Beban Operasional',valueCell(-n(c.operating_expense)),valueCell(-n(p.operating_expense))),
  row('Beban Keuangan',valueCell(-n(c.finance_expense)),valueCell(-n(p.finance_expense))),
  row('Laba (Rugi) Sebelum Pajak',finalCell(c.profit_before_tax,profitReady),finalCell(p.profit_before_tax,prevProfitReady),'sub'),
  row('Beban Pajak Penghasilan',valueCell(-n(c.tax_expense)),valueCell(-n(p.tax_expense))),
  row('Laba (Rugi) Setelah Pajak',finalCell(c.profit_after_tax,profitReady),finalCell(p.profit_after_tax,prevProfitReady),'total')
 ];
 return '<div class="fsv2-report-title"><div><small>HASNARIA TERRACE</small><h2>Laporan Laba Rugi</h2><p>'+esc(monthLabel(state.period))+' · komparatif '+esc(monthLabel(d&&d.previous_period))+'</p></div><span class="fsv2-badge '+(cr?'':'warn')+'">'+(cr?'Siap review':(profitReady?'Laba sementara':'HPP belum lengkap'))+'</span></div>'+
 '<div class="fsv2-pl"><div class="finv7-compare-head"><span>Akun</span><span>'+esc(monthLabel(state.period))+'</span><span>'+esc(monthLabel(d&&d.previous_period))+'</span></div>'+paginateReportRows(rows,'income',8)+'</div>'+
 (!cr?'<div class="fsv2-note warn">Laba sementara dihitung dari pendapatan dan beban yang sudah tercatat. HPP belum terverifikasi, sehingga angka laba belum final.</div>':'');
}
function lineMap(a){var m={};(a||[]).forEach(function(x){m[x.account_code]=x});return m}
function renderPosition(d){
 var c=(d&&d.position_current)||{},p=(d&&d.position_previous)||{},cm=lineMap(d&&d.position_lines_current),pm=lineMap(d&&d.position_lines_previous);
 var groups=[['ASSET','ASET'],['LIABILITY','LIABILITAS'],['EQUITY','EKUITAS']],rows=[];
 groups.forEach(function(g){
  rows.push({section:g[1]});
  var codes={};Object.keys(cm).forEach(function(k){if(cm[k].account_type===g[0])codes[k]=1});Object.keys(pm).forEach(function(k){if(pm[k].account_type===g[0])codes[k]=1});
  Object.keys(codes).sort().forEach(function(code){var a=cm[code]||pm[code]||{};rows.push({html:row((a.account_code||code)+' · '+(a.account_name||''),valueCell(cm[code]&&cm[code].ending_balance||0),valueCell(pm[code]&&pm[code].ending_balance||0))})});
  if(g[0]==='ASSET')rows.push({html:row('JUMLAH ASET',valueCell(c.total_assets),valueCell(p.total_assets),'sub')});
  if(g[0]==='LIABILITY')rows.push({html:row('JUMLAH LIABILITAS',valueCell(c.total_liabilities),valueCell(p.total_liabilities),'sub')});
  if(g[0]==='EQUITY'){rows.push({html:row('Saldo laba (defisit) · hasil terakumulasi',valueCell(c.retained_earnings_derived),valueCell(p.retained_earnings_derived))});rows.push({html:row('JUMLAH EKUITAS',valueCell(c.total_equity),valueCell(p.total_equity),'sub')})}
 });
 rows.push({html:row('JUMLAH LIABILITAS DAN EKUITAS',valueCell(c.liabilities_and_equity),valueCell(p.liabilities_and_equity),'total')});
 return '<div class="fsv2-report-title"><div><small>HASNARIA TERRACE</small><h2>Laporan Posisi Keuangan</h2><p>'+esc(monthLabel(state.period))+' · komparatif '+esc(monthLabel(d&&d.previous_period))+'</p></div><span class="fsv2-badge '+(n(c.balance_delta)<.01?'':'warn')+'">'+(n(c.balance_delta)<.01?'Seimbang':'Perlu rekonsiliasi')+'</span></div>'+
 '<div class="fsv2-pl"><div class="finv7-compare-head"><span>Akun</span><span>'+esc(monthLabel(state.period))+'</span><span>'+esc(monthLabel(d&&d.previous_period))+'</span></div>'+paginateReportRows(rows,'position',8)+'</div>'+
 '<div class="fsv2-note '+((d&&d.readiness&&d.readiness.ready_to_close)?'':'warn')+'">Posisi keuangan dibentuk dari double-entry ledger. Saldo laba masih bersifat derived sampai proses tutup buku dan HPP selesai.</div>';
}
function renderNotes(d){var x=(d&&d.notes)||{},r=(d&&d.readiness)||{};return '<div class="fsv2-report-title"><div><small>HASNARIA TERRACE</small><h2>Catatan atas Laporan Keuangan</h2><p>'+esc(monthLabel(state.period))+' · ringkasan internal</p></div><span class="fsv2-badge warn">Belum pernyataan kepatuhan</span></div>'+
 '<div class="finv7-note-grid finv7-note-grid-spaced"><div class="finv7-note-card"><span>Kerangka</span><b>'+esc(x.framework_label||'Format mengacu SAK EMKM - internal')+'</b></div><div class="finv7-note-card"><span>Dasar penyusunan</span><b>'+esc(x.basis||'Biaya historis dan basis akrual')+'</b></div><div class="finv7-note-card"><span>Mata uang</span><b>'+esc(x.currency||'IDR')+'</b></div><div class="finv7-note-card"><span>Informasi komparatif</span><b>'+(x.comparative_required?'Periode sebelumnya disajikan':'—')+'</b></div><div class="finv7-note-card"><span>Status HPP</span><b>'+esc(x.hpp_status||'belum lengkap')+' · '+pct(x.cogs_coverage_pct)+'</b></div><div class="finv7-note-card"><span>Status periode</span><b>'+esc(r.period_status||'open')+' · '+(r.ready_to_close?'siap tutup':'belum siap tutup')+'</b></div></div>'+
 '<div class="finv7-blocker"><b>Catatan kualitas data</b><br>'+(esc(r.blockers||'Tidak ada blocker terdeteksi')||'Tidak ada blocker terdeteksi')+'<br><span class="finv7-muted">Laporan tidak diberi label “patuh SAK EMKM” sebelum seluruh data, kebijakan, dan penutupan periode tervalidasi.</span></div>';}

function alertMarkup(){var a=state.alerts||[];if(!a.length)return'';return '<div class="finv7-blocker"><b>⚠ Data keuangan yang perlu dilengkapi ('+a.length+')</b><br>'+a.map(function(x){return '<span><b>'+esc(x.title)+'</b> — '+esc(x.message)+'</span>'}).join('<br>')+'<br><span class="finv7-muted">Data yang tersedia tetap dipakai. Item kosong tidak diisi dengan asumsi dan akan hilang dari notifikasi setelah dilengkapi.</span></div>'}
function renderOwnerDashboard(){
 var rows=state.management||[];
 var cur=rows.find(function(x){return periodKey(x.month)===state.period})||{};
 var dataError=state.managementError;
 var prev=rows.filter(function(x){return periodKey(x.month)<state.period}).sort(function(a,b){return periodKey(b.month).localeCompare(periodKey(a.month))})[0]||{};
 var chartRows=rows.filter(function(x){return periodKey(x.month)<=state.period}).slice(0,6);
 var cashIn=n(cur.known_cash_in),cashOut=n(cur.known_cash_out),net=n(cur.net_known_cash_movement);
 var rev=n(cur.sales_revenue),expense=n(cur.total_purchase_expense),profit=n(cur.profit_after_tax),margin=rev?profit/rev*100:0;
 var bs=(state.budgets||[]).filter(function(x){return periodKey(x.period_start)===state.period});
 var change=prev.sales_revenue?((rev-prev.sales_revenue)/prev.sales_revenue*100):0;
 var maxNet=Math.max.apply(null,chartRows.map(function(x){return Math.abs(n(x.net_known_cash_movement))}))||1;
 var cashRows=chartRows.map(function(x){
   var nn=n(x.net_known_cash_movement),w=Math.min(100,Math.abs(nn)/maxNet*100);
   return '<div><span>'+esc(monthLabel(x.month))+'</span><svg class="finmg-cash-bar '+(nn<0?'neg':'')+'" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="'+w.toFixed(2)+'" height="8" rx="4" fill="'+(nn<0?'#c46b65':'#16866b')+'"></rect></svg><strong class="'+(nn<0?'neg':'')+'">'+money(nn)+'</strong></div>';
 }).join('');
 var budgetRows=bs.slice(0,8).map(function(x){
   var u=n(x.utilization_pct),over=u>100;
   return '<div><span>'+esc(x.category)+'</span><b class="'+(over?'neg':'')+'">'+money(x.actual_amount)+' / '+money(x.budget_amount)+'</b><small class="'+(over?'neg':'')+'">'+pct(u)+(over?' · OVER BUDGET':'')+'</small></div>';
 }).join('');
 return '<section class="finmg-dashboard" data-finance-management="1">'+
 '<div class="finmg-dash-head"><div><span>OWNER CONTROL CENTER</span><h2>Kesehatan Keuangan</h2><p>Ringkasan keputusan untuk '+esc(monthLabel(state.period))+'.</p></div><span class="finmg-dash-status '+(cur.cashflow_data_status==='classified'?'ok':'warn')+'">'+esc(cur.cashflow_data_status==='classified'?'Cashflow terklasifikasi':'Cashflow sebagian')+'</span></div>'+
 (dataError?'<div class="finmg-data-error" role="alert"><b>Data keuangan belum berhasil dimuat</b><br>'+esc(dataError)+'</div>':'')+
 '<div class="finmg-dash-kpis">'+
 '<div><span>Omzet</span><b>'+money(rev)+'</b><small>'+((change>=0?'▲ ':'▼ '))+Math.abs(change).toFixed(1)+'% vs sebelumnya</small></div>'+
 '<div><span>Laba / Rugi</span><b>'+money(profit)+'</b><small>Margin '+pct(margin)+'</small></div>'+
 '<div><span>Kas Masuk</span><b>'+money(cashIn)+'</b><small>Teridentifikasi</small></div>'+
 '<div><span>Kas Keluar</span><b>'+money(cashOut)+'</b><small>Teridentifikasi</small></div>'+
 '<div><span>Pergerakan Kas</span><b class="'+(net<0?'neg':'')+'">'+money(net)+'</b><small>'+esc(cur.cashflow_data_status||'status belum tersedia')+'</small></div>'+
 '</div>'+
 '<div class="finmg-dash-grid">'+
 '<div class="finmg-panel"><div class="finmg-panel-head"><b>Arus Kas Bulanan</b><span>6 bulan</span></div><div class="finmg-cash-list">'+cashRows+'</div></div>'+
 '<div class="finmg-panel"><div class="finmg-panel-head"><b>Budget vs Aktual</b><span>'+bs.length+' pos</span></div>'+
 (bs.length?'<div class="finmg-budget-list">'+budgetRows+'</div>':'<div class="finmg-empty">Belum ada budget untuk periode ini.</div>')+
 '</div></div>'+
 '<div class="finmg-dash-actions"><span><b>Kontrol biaya:</b> Total pembelian '+money(expense)+(rev?' · '+(expense/rev*100).toFixed(1)+'% dari omzet':'')+'</span><span><b>Status data:</b> '+esc(cur.cashflow_data_status||'belum tersedia')+'</span></div>'+
 '</section>';
}
function reportBody(){if(!state.detail)return'<div class="finv7-empty">Laporan belum berhasil dibaca dari database. Data transaksi tetap tersimpan; gunakan Refresh untuk mencoba kembali.</div>';if(state.view==='position')return renderPosition(state.detail);return renderIncome(state.detail)}
function render(){
 var root=ensureRoot();if(!root)return;
 if(state.loading&&!state.pack){root.innerHTML='<div class="fsv2-report finv7-loading-panel"><span class="finv7-spinner"></span></div>';return}
 var periods=(state.pack&&state.pack.periods)||[],r=(state.detail&&state.detail.readiness)||currentPeriodMeta()||{};
 var pageTabs='<nav class="finv7-main-tabs" aria-label="Halaman Keuangan"><button type="button" class="'+(state.page==='control'?'on':'')+'" data-fin-page="control" aria-current="'+(state.page==='control'?'page':'false')+'"><b>01</b><span>Kontrol Keuangan</span><small>Ringkasan &amp; monitoring</small></button><button type="button" class="'+(state.page==='reports'?'on':'')+'" data-fin-page="reports" aria-current="'+(state.page==='reports'?'page':'false')+'"><b>02</b><span>Laporan Keuangan</span><small>Posisi, laba rugi &amp; catatan</small></button></nav>';
 var controlPage='<section class="finv7-page finv7-control-page" data-fin-page-panel="control">'+renderOwnerDashboard()+readinessMarkup(r)+alertMarkup()+'</section>';
 var reportPage='<section class="finv7-page finv7-reports-page" data-fin-page-panel="reports"><div class="finv7-report-tabs"><button class="'+(state.view==='position'?'on':'')+'" data-fin-view="position">Posisi Keuangan</button><button class="'+(state.view==='income'?'on':'')+'" data-fin-view="income">Laba Rugi</button></div>'+(state.message?'<div class="fsv2-note warn">'+esc(state.message)+'</div>':'')+'<div class="fsv2-pl-grid"><article class="fsv2-report">'+reportBody()+'</article><aside class="fsv2-side"><button class="fsv2-btn soft" data-fin-v6-open="purchase_quality"><b>Perlu Dilengkapi</b><small>Review data Pembelian yang belum lengkap</small></button><button class="fsv2-btn" data-fin-v6-open="journal"><b>Jurnal Umum</b><small>Debit / kredit canonical</small></button><button class="fsv2-btn soft" data-fin-v6-open="ledger"><b>Buku Besar</b><small>Mutasi dan saldo per akun</small></button><button class="fsv2-btn soft" data-fin-v6-open="trial"><b>Neraca Saldo</b><small>Opening, debit, kredit, ending</small></button><div class="fsv2-side-card"><b>Status periode</b><p>'+(r.ready_to_close?'Seluruh kontrol utama lulus.':'Belum siap ditutup. '+esc(r.blockers||''))+'</p><div class="finv7-statusline"><small>'+esc(String(r.period_status||'open').toUpperCase())+'</small><button class="fsv2-btn finv7-close" data-fin-close-period '+(!r.ready_to_close||r.period_status==='closed'?'disabled':'')+'>'+((r.period_status==='closed')?'Closed':'Tutup Periode')+'</button></div></div></aside></div></section>';
 root.innerHTML='<div class="fsv2-head"><div><div class="finv7-headline"><div class="fsv2-eyebrow">FINANCIAL WORKSPACE</div><span class="finv7-framework">SAK EMKM · INTERNAL</span></div><h1>Keuangan</h1><p>Kontrol kondisi keuangan dan laporan disajikan pada halaman terpisah.</p></div><div class="fsv2-head-right"><label class="fsv2-field"><span>Bulan</span><select id="financeV6Period" data-month-filter="ops">'+periods.map(function(x){var p=periodKey(x.period_month);return'<option value="'+p+'"'+(p===state.period?' selected':'')+'>'+esc(monthLabel(p))+'</option>'}).join('')+'</select></label><button class="fsv2-btn ghost" data-fin-v6-refresh>'+(state.loading?'Memuat…':'↻ Refresh')+'</button></div></div>'+pageTabs+(state.page==='reports'?reportPage:controlPage);
}

function table(rows,cols){return'<div class="fsv2-table-wrap"><table class="fsv2-table"><thead><tr>'+cols.map(function(c){return'<th class="'+(c.num?'num':'')+'">'+esc(c.label)+'</th>'}).join('')+'</tr></thead><tbody>'+rows.map(function(x){return'<tr>'+cols.map(function(c){var v=typeof c.get==='function'?c.get(x):x[c.key];return'<td class="'+(c.num?'num':'')+'">'+(c.money?(n(v)?money(v):'—'):esc(v==null?'—':v))+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table></div>'}
async function loadDetailRows(kind){if(state.detailRows[kind])return state.detailRows[kind];await waitReady();var view=kind==='ledger'?'finance_ledger_view_v1':'finance_journal_view_v1';var q=db.from(view).select('*').eq('brand_id',BRAND).eq('period_month',state.period).order('entry_date',{ascending:true}).order('entry_id',{ascending:true}).order('line_no',{ascending:true}).limit(5000);var r=await q;if(r.error)throw r.error;state.detailRows[kind]=r.data||[];return state.detailRows[kind]}
function modalShell(title,body){var old=document.getElementById('finV6Modal');if(old)old.remove();var el=document.createElement('div');el.id='finV6Modal';el.className='fsv2-overlay';el.innerHTML='<div class="fsv2-modal"><div class="fsv2-modal-head"><div><h2>'+esc(title)+'</h2><p>'+esc(monthLabel(state.period))+'</p></div><button class="fsv2-close" data-fin-v6-close>×</button></div><div class="fsv2-modal-body">'+body+'</div></div>';document.body.appendChild(el)}
async function openDetail(kind){try{if(kind==='purchase_quality'){var pq=await db.from('finance_purchase_data_quality_queue_v1').select('*').order('priority_rank',{ascending:true}).order('effective_date',{ascending:false}).limit(1000);if(pq.error)throw pq.error;var pr=pq.data||[];modalShell('Data Pembelian perlu dilengkapi',table(pr,[{label:'Tanggal',get:function(x){return dateLabel(x.effective_date)}},{label:'Item',key:'item_name'},{label:'Status',key:'mapping_status'},{label:'Nilai',key:'total_amount',num:true,money:true},{label:'Tindakan',key:'required_action'}]));return}if(kind==='trial'){var t=(state.detail&&state.detail.trial_balance)||[];modalShell('Neraca Saldo',table(t,[{label:'Kode',key:'account_code'},{label:'Akun',key:'account_name'},{label:'Opening',key:'opening_balance',num:true,money:true},{label:'Debit',key:'period_debit',num:true,money:true},{label:'Kredit',key:'period_credit',num:true,money:true},{label:'Ending',key:'ending_balance',num:true,money:true}]));return}var rows=await loadDetailRows(kind);if(kind==='journal'){var dr=rows.reduce(function(a,x){return a+n(x.debit)},0),cr=rows.reduce(function(a,x){return a+n(x.credit)},0);modalShell('Jurnal Umum','<div class="finv7-modal-status"><span class="finv7-pill">Baris <b>'+rows.length+'</b></span><span class="finv7-pill">Debit <b>'+money(dr)+'</b></span><span class="finv7-pill">Kredit <b>'+money(cr)+'</b></span><span class="finv7-pill">Selisih <b>'+money(dr-cr)+'</b></span></div>'+table(rows,[{label:'Tanggal',get:function(x){return dateLabel(x.entry_date)}},{label:'Sumber',key:'source_type'},{label:'Keterangan',key:'description'},{label:'Akun',get:function(x){return x.account_code+' · '+x.account_name}},{label:'Debit',key:'debit',num:true,money:true},{label:'Kredit',key:'credit',num:true,money:true}]));return}var g={};rows.forEach(function(x){if(!g[x.account_code])g[x.account_code]=[];g[x.account_code].push(x)});var body='<div class="fsv2-ledger-list">'+Object.keys(g).sort().map(function(code){var a=g[code],last=a[a.length-1]||{};return'<details class="fsv2-ledger-card"><summary><b>'+esc(code+' · '+(last.account_name||''))+'</b><span>'+a.length+' baris</span><strong>'+money(last.running_balance||0)+'</strong></summary>'+table(a,[{label:'Tanggal',get:function(x){return dateLabel(x.entry_date)}},{label:'Keterangan',key:'description'},{label:'Debit',key:'debit',num:true,money:true},{label:'Kredit',key:'credit',num:true,money:true},{label:'Saldo',key:'running_balance',num:true,money:true}])+'</details>'}).join('')+'</div>';modalShell('Buku Besar',body)}catch(e){alert('Gagal memuat detail keuangan: '+(e.message||e))}}

async function closePeriod(){var r=(state.detail&&state.detail.readiness)||{};if(!r.ready_to_close){alert('Periode belum siap ditutup: '+(r.blockers||'kontrol belum lengkap'));return}if(!window.confirm('Tutup periode '+monthLabel(state.period)+'? Transaksi pada periode tertutup akan dikunci oleh kontrol akuntansi.'))return;var x=await db.rpc('close_accounting_period',{p_period_id:r.accounting_period_id,p_note:'Ditutup dari tab Keuangan'});if(x.error){alert('Gagal menutup periode: '+x.error.message);return}if(window.__HASNARIA_DATA_SYNC)window.__HASNARIA_DATA_SYNC.notify('finance-closed');state.synced={};await refresh(true)}

async function refresh(force){if(state.loading)return;state.seq++;var seq=state.seq;state.loading=true;state.message='';if(force){state.pack=null;state.detail=null;state.alerts=[];state.management=[];state.budgets=[]}render();try{await fetchPack();if(seq!==state.seq)return;state.loading=false;render();Promise.all([fetchDetail().catch(function(e){if(seq===state.seq)state.message='Laporan periode belum termuat: '+(e.message||e)}),fetchManagement().catch(function(e){state.managementError=String(e&&e.message||e||'Query keuangan gagal');console.error('[Hasnaria Finance Management]',e);return[]}),fetchBudgets().catch(function(){return[]}),fetchAlerts().catch(function(){return[]})]).then(function(){if(seq===state.seq)render()})}catch(e){if(seq===state.seq){state.message='Gagal memuat laporan keuangan: '+(e.message||e);state.loading=false;render()}}}

function canSyncReport(){var h=getHost(),c=window.__HASNARIA_CONTEXT,s=window.__HASNARIA_DATA_SYNC,modal=['finV6Modal','finP4Modal','finP4ActionModal','finP5Modal','finP5Reopen'].some(function(id){return!!document.getElementById(id)});return!!(h&&!h.classList.contains('hidden')&&c&&c.role==='owner'&&h.querySelector('[data-finance-v6="1"]')&&!modal&&s&&s.canRefresh(h,'#financeV6Period'))}
async function syncReport(){
  if(state.loading||state.syncing||!state.period||!canSyncReport())return;
  db=db||window.__HASNARIA_DB;if(!db)return;
  var p=state.period,seq=state.seq,c=window.__HASNARIA_CONTEXT,h=getHost(),root=h.querySelector('[data-finance-v6="1"]');state.syncing=true;
  try{
    // Background refresh only reads: the explicit Refresh flow owns journal rebuilding.
    var all=await Promise.all([
      db.rpc('get_finance_reporting_pack_v1',{p_brand:BRAND}),
      requestPeriodPack(p),
      db.from('ui_finance_alerts').select('*').order('sort_order',{ascending:true})
    ]);
    if(seq!==state.seq||state.loading||state.period!==p||c!==window.__HASNARIA_CONTEXT||h!==getHost()||root!==h.querySelector('[data-finance-v6="1"]')||!canSyncReport())return;
    all.forEach(function(r){if(r.error)throw r.error});
    var pack=all[0].data||{periods:[],income:[],position:[],notes:[]},detail=all[1]||null,alerts=all[2].data||[];if(!detail||!detail.income_current||!detail.position_current)detail=await fetchDetailFallback(p,new Error('RPC sinkronisasi tidak mengembalikan paket laporan lengkap'));
    if(!(pack.periods||[]).some(function(x){return periodKey(x.period_month)===p})){
      var selected=(state.pack&&state.pack.periods||[]).find(function(x){return periodKey(x.period_month)===p});
      pack=Object.assign({},pack,{periods:(pack.periods||[]).concat([selected||{period_month:p}])});
    }
    var changed=JSON.stringify([state.pack,state.detail,state.alerts])!==JSON.stringify([pack,detail,alerts]);
    state.pack=pack;state.detail=detail;state.alerts=alerts;state.detailRows={};
    if(changed)render();
  }finally{state.syncing=false}
}
function registerSync(){var s=window.__HASNARIA_DATA_SYNC;if(s)s.register('owner-finance-report',syncReport)}
registerSync();window.addEventListener('hasnaria:data-sync-ready',registerSync);
function mount(opts){opts=opts||{};ensureCss();ensureRoot();var force=!!opts.force||sourceDirty;sourceDirty=false;refresh(force);return true}
function markSourceDirty(){sourceDirty=true;state.synced={};state.detail=null;state.detailRows={};state.pack=null;state.alerts=[];state.management=[];state.budgets=[];if(getHost()&&!getHost().classList.contains('hidden'))setTimeout(function(){refresh(true)},120)}
window.addEventListener('hasnaria:sales-saved',markSourceDirty);
window.addEventListener('hasnaria:expense-saved',markSourceDirty);
window.__HASNARIA_FINANCE_V6_MOUNT=mount;

function bind(){if(window.__HASNARIA_FINANCE_V6_BOUND)return;window.__HASNARIA_FINANCE_V6_BOUND=true;document.addEventListener('change',function(e){if(e.target&&e.target.id==='financeV6Period'){state.period=e.target.value;state.reportPage=1;state.detail=null;state.detailRows={};refresh(false)}},true);document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-fin-v6-refresh],[data-fin-v6-open],[data-fin-v6-close],[data-fin-page],[data-fin-view],[data-fin-report-page],[data-fin-close-period]');if(!t)return;if(t.hasAttribute('data-fin-v6-close')){var m=document.getElementById('finV6Modal');if(m)m.remove();return}if(t.hasAttribute('data-fin-page')){state.page=t.getAttribute('data-fin-page');render();return}if(t.hasAttribute('data-fin-view')){state.view=t.getAttribute('data-fin-view');state.reportPage=1;render();return}if(t.hasAttribute('data-fin-report-page')){state.reportPage=Number(t.getAttribute('data-fin-report-page'))||1;render();return}if(t.hasAttribute('data-fin-v6-open')){openDetail(t.getAttribute('data-fin-v6-open'));return}if(t.hasAttribute('data-fin-close-period')){closePeriod();return}if(t.hasAttribute('data-fin-v6-refresh')){state.synced={};refresh(true)}},true)}
function boot(){ensureCss();bind();var i=0;(function tick(){var c=window.__HASNARIA_CONTEXT,h=getHost();if(c&&c.role==='owner'&&h){if(!h.classList.contains('hidden'))mount({force:false});return}if(i++<100)setTimeout(tick,100)})()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
