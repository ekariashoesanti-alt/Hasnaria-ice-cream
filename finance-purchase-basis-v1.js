(function(){
'use strict';
if(window.__HASNARIA_FINANCE_PURCHASE_BASIS_V3)return;
window.__HASNARIA_FINANCE_PURCHASE_BASIS_V3=true;
window.__HASNARIA_FINANCE_PURCHASE_BASIS_V2=true;

var BRAND='a36d4b4f-3ccc-4a78-8aeb-b868f0407ea4';
var db=null,pack=null,observer=null,timer=0,patching=false,loading=false,loadedPeriod='',requestSeq=0,syncing=false,lastReport=null,lastReportMarkup='',reportPage=1;
var MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function n(v){v=Number(v);return isFinite(v)?v:0}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){var x=n(v),a=Math.abs(x);if(a>=1e9)return'Rp '+(x/1e9).toLocaleString('id-ID',{maximumFractionDigits:2})+' M';if(a>=1e6)return'Rp '+(x/1e6).toLocaleString('id-ID',{maximumFractionDigits:2})+' jt';if(a>=1e3)return'Rp '+(x/1e3).toLocaleString('id-ID',{maximumFractionDigits:0})+' rb';return'Rp '+x.toLocaleString('id-ID',{maximumFractionDigits:0})}
function periodKey(v){var s=String(v||'');return /^\d{4}-\d{2}/.test(s)?s.slice(0,7)+'-01':''}
function monthLabel(v){var p=periodKey(v);if(!p)return'—';return MONTHS[Number(p.slice(5,7))-1]+' '+p.slice(0,4)}
function isOwner(){var c=window.__HASNARIA_CONTEXT;return!!(c&&c.role==='owner')}
function host(){var h=document.getElementById('ops');return h&&!h.classList.contains('hidden')?h:null}
function root(){var h=host();return h?h.querySelector('[data-finance-v6="1"]'):null}
function selectedPeriod(){var e=document.getElementById('financeV6Period');return periodKey(e&&e.value)}
function incomeActive(r){return!!(r&&r.querySelector('[data-fin-view="income"].on'))}
function row(label,cur,prev,cls,negative){return'<div class="finv7-row '+(cls||'')+'"><span>'+esc(label)+'</span><strong>'+(negative?'-':'')+esc(money(cur))+'</strong><strong>'+(negative?'-':'')+esc(money(prev))+'</strong></div>'}
function pill(text,cls){return'<span class="finmg-pill '+(cls||'')+'">'+esc(text)+'</span>'}
function ensureCss(){}

function patchHealth(r){
  var h=r&&r.querySelector('.finv7-health');if(!h)return;
  Array.prototype.slice.call(h.children).forEach(function(x){if(/Coverage HPP|Basis laporan/i.test(x.textContent||'')&&!x.hasAttribute('data-finmg-basis'))x.remove()});
  var c=pack&&pack.purchase_control_current||{},match=c.finance_link_status==='MATCH';
  var basis=h.querySelector('[data-finmg-basis]');if(!basis){basis=document.createElement('span');basis.setAttribute('data-finmg-basis','1');h.insertBefore(basis,h.firstChild)}if(basis.innerHTML!=='Basis laporan <b>Pengeluaran Operasional</b>')basis.innerHTML='Basis laporan <b>Pengeluaran Operasional</b>';
  var link=h.querySelector('[data-finmg-link]');if(!link){link=document.createElement('span');link.setAttribute('data-finmg-link','1');h.insertBefore(link,basis.nextSibling)}var cls=match?'':'warn',html='Purchase → Journal <b>'+(match?'MATCH':'CHECK')+'</b>';if(link.className!==cls)link.className=cls;if(link.innerHTML!==html)link.innerHTML=html;
}
function patchNotesCards(report){
  Array.prototype.forEach.call(report.querySelectorAll('.finv7-note-card'),function(card){var s=card.querySelector('span'),b=card.querySelector('b');if(s&&/Status HPP/i.test(s.textContent||'')){s.textContent='Basis biaya';if(b)b.textContent='Pembelian · jurnal double-entry'}})
  Array.prototype.forEach.call(report.querySelectorAll('.fsv2-note'),function(note){if(/HPP|coverage/i.test(note.textContent||'')){note.classList.remove('warn');note.textContent='Model aktif tidak menggunakan HPP. Nilai Pembelian menjadi beban; kuantitas stockable tetap masuk Stok.'}})
}
function renderIncome(report){
  if(!pack)return;
  var c=pack.current||{},p=pack.previous||{},ctl=pack.purchase_control_current||{};
  var match=n(c.operational_expense_rows)>0;
  var rows=[
    row('Pendapatan Penjualan',c.revenue_sales,p.revenue_sales),
    row('Pendapatan Lain-lain',c.other_income,p.other_income),
    row('Jumlah Pendapatan',n(c.revenue_sales)+n(c.other_income),n(p.revenue_sales)+n(p.other_income),'sub'),
    row('Beban Administrasi',c.admin_expense,p.admin_expense,'',true),
    row('Beban Pemeliharaan',c.maintenance_expense,p.maintenance_expense,'',true),
    row('Beban Bahan Baku',c.raw_material_expense,p.raw_material_expense,'',true),
    row('Beban Kepegawaian',c.personnel_expense,p.personnel_expense,'',true)
  ];
  if(n(c.other_purchase_expense)||n(p.other_purchase_expense))rows.push(row('Beban Pembelian Lain',c.other_purchase_expense,p.other_purchase_expense,'',true));
  rows.push(row('Total Pengeluaran Operasional',c.total_operating_expense,p.total_operating_expense,'sub',true));
  rows.push(row('Beban Keuangan',c.finance_expense,p.finance_expense,'',true));
  rows.push(row('Laba (Rugi) Sebelum Pajak',c.profit_before_tax,p.profit_before_tax,'sub'));
  rows.push(row('Beban Pajak Penghasilan',c.tax_expense,p.tax_expense,'',true));
  rows.push(row('Laba (Rugi) Setelah Pajak',c.profit_after_tax,p.profit_after_tax,'total'));
  var firstPageSize=9,otherPageSize=8;
  var total=Math.max(1,rows.length<=firstPageSize?1:1+Math.ceil((rows.length-firstPageSize)/otherPageSize));
  reportPage=Math.max(1,Math.min(total,reportPage));
  var start=reportPage===1?0:firstPageSize+(reportPage-2)*otherPageSize;
  var visible=rows.slice(start,start+(reportPage===1?firstPageSize:otherPageSize));
  var pagination=total>1?'<nav class="finv7-report-pagination" aria-label="Halaman rincian laba rugi"><span>Baris '+(start+1)+'–'+(start+visible.length)+' dari '+rows.length+'</span><div><button type="button" data-finmg-page="'+Math.max(1,reportPage-1)+'" '+(reportPage<=1?'disabled':'')+'>‹ Sebelumnya</button><b>Halaman '+reportPage+' / '+total+'</b><button type="button" data-finmg-page="'+Math.min(total,reportPage+1)+'" '+(reportPage>=total?'disabled':'')+'>Berikutnya ›</button></div></nav>':'';
  var html='<div class="fsv2-report-title"><div><small>HASNARIA TERRACE · LAPORAN MANAJEMEN</small><h2>Laba Rugi</h2><p>'+esc(monthLabel(pack.period))+' · komparatif '+esc(monthLabel(pack.previous_period))+'</p></div><span class="fsv2-badge '+(match?'':'warn')+'">Basis Pembelian · Jurnal</span></div>'+
    '<div class="fsv2-pl"><div class="finv7-compare-head"><span>Akun</span><span>'+esc(monthLabel(pack.period))+'</span><span>'+esc(monthLabel(pack.previous_period))+'</span></div>'+visible.join('')+pagination+'</div>'+

    (n(ctl.provisional_journal_rows)>0?'<div class="finmg-note warn"><b>'+n(ctl.provisional_journal_rows).toLocaleString('id-ID')+' transaksi</b> belum memiliki sumber pembayaran final. Nilai beban tetap tercatat, tetapi akun lawan sementara harus direkonsiliasi sebelum tutup buku.</div>':'')+
    (!match?'<div class="finmg-note bad">Nilai Pembelian dan jurnal belum sama. Tutup buku tidak boleh dilakukan sampai delta menjadi Rp0.</div>':'');
  if(lastReport!==report||lastReportMarkup!==html){report.innerHTML=html;lastReport=report;lastReportMarkup=html}
}
function patchReport(){
  if(patching||loadedPeriod!==selectedPeriod())return;var r=root();if(!r)return;patchHealth(r);var report=r.querySelector('.fsv2-report');if(!report)return;
  patching=true;try{if(incomeActive(r)&&pack)renderIncome(report);else patchNotesCards(report)}finally{patching=false}
}
async function load(force){
  if(!db||!isOwner())return;var p=selectedPeriod();if(!p||loading)return;
  if(!force&&pack&&loadedPeriod===p){patchReport();return}
  loading=true;var seq=++requestSeq,c=window.__HASNARIA_CONTEXT;
  try{var q=await db.rpc('get_finance_management_period_v1',{p_brand:BRAND,p_period:p});if(q.error)throw q.error;if(seq!==requestSeq||p!==selectedPeriod()||c!==window.__HASNARIA_CONTEXT)return;pack=q.data||null;loadedPeriod=p;setTimeout(patchReport,20)}catch(e){if(window.console&&console.warn)console.warn('Finance management purchase-journal:',e&&e.message?e.message:e)}finally{loading=false;if((seq!==requestSeq||p!==selectedPeriod())&&selectedPeriod())schedule(false)}
}
function canSyncReport(){var h=host(),s=window.__HASNARIA_DATA_SYNC,modal=['finV6Modal','finP4Modal','finP4ActionModal','finP5Modal','finP5Reopen'].some(function(id){return!!document.getElementById(id)});return!!(isOwner()&&root()&&!modal&&s&&s.canRefresh(h,'#financeV6Period'))}
async function syncReport(){
  if(loading||syncing||!canSyncReport())return;var p=selectedPeriod();db=db||window.__HASNARIA_DB;if(!p||!db)return;
  var seq=requestSeq,c=window.__HASNARIA_CONTEXT,r=root();syncing=true;
  try{var q=await db.rpc('get_finance_management_period_v1',{p_brand:BRAND,p_period:p});if(q.error)throw q.error;if(seq!==requestSeq||loading||p!==selectedPeriod()||c!==window.__HASNARIA_CONTEXT||r!==root()||!canSyncReport())return;var next=q.data||null,changed=JSON.stringify(pack)!==JSON.stringify(next);pack=next;loadedPeriod=p;if(changed)patchReport()}finally{syncing=false}
}
function registerSync(){var s=window.__HASNARIA_DATA_SYNC;if(s)s.register('owner-finance-management',syncReport)}
registerSync();window.addEventListener('hasnaria:data-sync-ready',registerSync);
function schedule(force){ensureCss();clearTimeout(timer);timer=setTimeout(function(){patchReport();load(!!force)},80)}
function boot(){
  db=window.__HASNARIA_DB||null;var tries=0;
  (function wait(){db=db||window.__HASNARIA_DB||null;var h=document.getElementById('ops');if(db&&h&&isOwner()){
    ensureCss();observer=new MutationObserver(function(){if(!patching&&root())schedule(false)});observer.observe(h,{childList:true,subtree:true});
    document.addEventListener('change',function(e){if(e.target&&e.target.id==='financeV6Period'){requestSeq++;pack=null;loadedPeriod='';reportPage=1;schedule(true)}},true);
    document.addEventListener('click',function(e){var page=e.target&&e.target.closest?e.target.closest('[data-finmg-page]'):null;if(page){reportPage=Number(page.getAttribute('data-finmg-page'))||1;var r=root(),report=r&&r.querySelector('.fsv2-report');if(report&&incomeActive(r)&&pack)renderIncome(report);return}var t=e.target&&e.target.closest?e.target.closest('[data-tab="ops"],[data-fin-view]'):null;if(t){if(t.hasAttribute('data-fin-view')&&t.getAttribute('data-fin-view')==='income')reportPage=1;setTimeout(function(){schedule(false)},120)}},true);
    window.addEventListener('hasnaria:finance-rebuilt',function(){requestSeq++;pack=null;loadedPeriod='';schedule(true)});window.addEventListener('hasnaria:sales-saved',function(){requestSeq++;pack=null;loadedPeriod='';schedule(true)});window.addEventListener('hasnaria:expense-saved',function(){requestSeq++;pack=null;loadedPeriod='';schedule(true)});
    document.addEventListener('hasnaria:purchase-imported',function(){requestSeq++;pack=null;loadedPeriod='';schedule(true)},true);
    schedule(true);return
  }if(tries++<150)setTimeout(wait,100)})()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
