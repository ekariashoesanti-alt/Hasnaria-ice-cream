(function(){
'use strict';
if(window.__HASNARIA_ADMIN_V2&&typeof window.__HASNARIA_ADMIN_V2.mount==='function')return;

var BRAND='a36d4b4f-3ccc-4a78-8aeb-b868f0407ea4';
var MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var S={periods:[],period:'',dataPeriod:'',overview:null,chart:[],trend:[],monthlyStructure:[],detail:[],loading:false,error:'',detailOpen:false,detailLoading:false,detailError:'',seq:0,syncing:false,opsMode:false,hostId:'administrasi',lastGood:null};

function db(){return window.__HASNARIA_DB}
function getHost(){return document.getElementById(S.hostId||'administrasi')}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function n(v){v=Number(v);return Number.isFinite(v)?v:0}
function money(v){return'Rp'+n(v).toLocaleString('id-ID',{maximumFractionDigits:0})}
function key(v){var s=String(v||'');return /^\d{4}-\d{2}/.test(s)?s.slice(0,7):''}
function monthLabel(v){var k=key(v);return k?MONTHS[Number(k.slice(5,7))-1]+' '+k.slice(0,4):'Periode belum tersedia'}
function cutLabel(){var k=key(S.period);if(!k)return'Periode belum tersedia';var y=Number(k.slice(0,4)),m=Number(k.slice(5,7)),last=new Date(Date.UTC(y,m,0)).getUTCDate();return'1–'+last+' '+monthLabel(k)}
function dateLabel(v){var s=String(v||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'—'}
function ensureCss(){if(!document.head)return;if(!document.getElementById('administration-ui5-css')){var l=document.createElement('link');l.id='administration-ui5-css';l.rel='stylesheet';l.href='/administration-v1.css?v=3';document.head.appendChild(l)}if(!document.getElementById('administration-analytics-v1-css')){var a=document.createElement('link');a.id='administration-analytics-v1-css';a.rel='stylesheet';a.href='/administration-analytics-v1.css?v=10';document.head.appendChild(a)}if(!document.getElementById('administration-analytics-v1-js')){var s=document.createElement('script');s.id='administration-analytics-v1-js';s.src='/administration-analytics-v1.js?v=10';s.async=true;document.head.appendChild(s)}if(!document.getElementById('administration-oneview-v1-css')){var ov=document.createElement('link');ov.id='administration-oneview-v1-css';ov.rel='stylesheet';ov.href='/administration-oneview-v1.css?v=3';document.head.appendChild(ov)}}

function periodOptions(){
 return S.periods.map(function(x){var k=key(x.period_start||x.period_key);return'<option value="'+esc(k)+'"'+(k===S.period?' selected':'')+'>'+esc(monthLabel(k))+'</option>'}).join('');
}
function card(label,value,sub,cls){return'<article class="ad5-card '+(cls||'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub||'')+'</small></article>'}
function chartMarkup(){
 if(S.loading&&!S.chart.length)return'<div class="ad5-empty">Memuat kategori…</div>';
 if(!S.chart.length)return'<div class="ad5-empty">Belum ada transaksi Pengeluaran pada periode ini.</div>';
 var colors=['#176b55','#d59a45','#78958a','#a9c9bc','#8a79a9','#d17b65','#5b8fb9','#b5a36b','#6c7f91','#b77b9a'],total=S.chart.reduce(function(a,x){return a+n(x.amount)},0),angle=-Math.PI/2,paths=[];
 S.chart.forEach(function(x,i){var share=total?n(x.amount)/total:0,next=angle+share*Math.PI*2,color=colors[i%colors.length],path='';if(share>=.999999)path='<circle cx="100" cy="100" r="82" fill="'+color+'"/>';else if(share>0){var x1=100+82*Math.cos(angle),y1=100+82*Math.sin(angle),x2=100+82*Math.cos(next),y2=100+82*Math.sin(next);path='<path d="M 100 100 L '+x1.toFixed(2)+' '+y1.toFixed(2)+' A 82 82 0 '+(share>.5?1:0)+' 1 '+x2.toFixed(2)+' '+y2.toFixed(2)+' Z" fill="'+color+'" stroke="#fff" stroke-width="1.5"><title>'+esc(x.category||'Administrasi')+' · '+money(x.amount)+' · '+(share*100).toFixed(1)+'%</title></path>'}paths.push(path);angle=next});
 var legend=S.chart.map(function(x,i){var share=total?n(x.amount)/total*100:0;return'<div class="ad5-pie-legend-item"><i class="ad5-pie-swatch c'+(i%10)+'"></i><span>'+esc(x.category||'Administrasi')+'</span><b>'+esc(money(x.amount))+'</b><small>'+share.toFixed(1)+'% · '+n(x.admin_rows).toLocaleString('id-ID')+' transaksi</small></div>'}).join('');
 return'<div class="ad5-pie-layout"><svg class="ad5-pie-svg" viewBox="0 0 200 200" role="img" aria-label="Komposisi pengeluaran seluruh kategori '+esc(monthLabel(S.period))+'">'+paths.join('')+'<circle cx="100" cy="100" r="47" fill="#fff"/><text x="100" y="94" text-anchor="middle" fill="#718179" font-size="9">TOTAL</text><text x="100" y="111" text-anchor="middle" fill="#173f34" font-size="11" font-weight="700">'+esc(money(total))+'</text></svg><div class="ad5-pie-legend">'+legend+'</div></div>';
}
function cumulativeTrendMarkup(){
 if(!S.trend.length)return'<div class="ad5-empty">Belum ada histori bulanan untuk membentuk tren kumulatif.</div>';
 var rows=S.trend,W=760,H=210,L=82,R=20,T=18,B=36,max=Math.max.apply(null,rows.filter(function(x){return x.hasData}).map(function(x){return x.cumulative}).concat([1]))*1.12,xp=function(i){return L+(rows.length===1?0:i*(W-L-R)/(rows.length-1))},yp=function(v){return T+(H-T-B)*(1-v/max)},g=[],valid=rows.map(function(x,i){return x.hasData?{row:x,index:i}:null}).filter(Boolean);
 [0,.25,.5,.75,1].forEach(function(t){var yy=yp(max*t);g.push('<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e7efeb"/><text x="'+(L-9)+'" y="'+(yy+3)+'" text-anchor="end" fill="#718179" font-size="9">'+esc(Math.round(max*t).toLocaleString('id-ID'))+'</text>')});
 var points=valid.map(function(v){return xp(v.index)+','+yp(v.row.cumulative)});rows.forEach(function(r,i){g.push('<text x="'+xp(i)+'" y="'+(H-10)+'" text-anchor="middle" fill="#718179" font-size="9">'+esc(r.period.slice(5,7)+'/'+r.period.slice(2,4))+'</text>')});
 var last=valid.length?valid[valid.length-1].row:null;
 return'<svg class="ad5-cumulative-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Tren kumulatif pengeluaran 12 bulan"><g>'+g.join('')+'</g><polyline points="'+points.join(' ')+'" fill="none" stroke="#176b55" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'+valid.map(function(v){var r=v.row,i=v.index;return'<circle cx="'+xp(i)+'" cy="'+yp(r.cumulative)+'" r="4" fill="#176b55"><title>'+esc(monthLabel(r.period)+' · Bulan ini: '+money(r.total)+' · Kumulatif: '+money(r.cumulative))+'</title></circle>'}).join('')+'</svg><div class="ad5-cumulative-summary"><span>Pengeluaran bulan terpilih <b>'+money(rows[rows.length-1].total)+'</b></span><span>Akumulasi dari data tersedia <b>'+money(last?last.cumulative:0)+'</b></span></div><small class="ad5-structure-note">Bulan tanpa riwayat sumber ditampilkan sebagai data belum tersedia, bukan nilai nol.</small>';
}
function fixedCost(item,category){
 var s=String((item||'')+' '+(category||'')).toUpperCase();
 return /BIAYA KARYAWAN|GAJI|SEWA|INTERNET|LANGGANAN|MAJOO|ADMINISTRASI|PAYROLL|UTILITIES_ELECTRICITY/.test(s);
}
function expenseCategoryLabel(v){
 var k=String(v||'').toLowerCase(),map={kitchen_fuel:'Gas / Bahan Bakar',small_equipment:'Peralatan Kecil',delivery_freight:'Pengiriman',admin_printing:'Administrasi & Cetak',cleaning_supplies:'Kebersihan',store_supplies:'Perlengkapan Toko',marketing_printing:'Promosi & Cetak',utilities_electricity:'Listrik'};
 return map[k]||k.replace(/_/g,' ').replace(/\b\w/g,function(x){return x.toUpperCase()})||'Pengeluaran';
}
function monthlyStructureMarkup(){
 if(!S.monthlyStructure.length)return'<div class="ad5-empty">Belum ada data bulanan untuk struktur biaya.</div>';
 var rows=S.monthlyStructure,tf=rows.reduce(function(a,x){return a+(x.hasData?n(x.fixed):0)},0),tv=rows.reduce(function(a,x){return a+(x.hasData?n(x.variable):0)},0),ti=rows.reduce(function(a,x){return a+(x.hasData?n(x.investment):0)},0);
 return'<div class="ad5-structure-summary"><span>Akumulasi Fix Cost <b>'+money(tf)+'</b></span><span>Akumulasi Variable Cost <b>'+money(tv)+'</b></span><span>Investasi terpisah <b>'+money(ti)+'</b></span></div><div class="ad5-table-wrap ad5-structure-wrap"><table class="ad5-table ad5-structure-table"><thead><tr><th>Bulan</th><th class="num">Fix Cost</th><th class="num">Variable Cost</th><th class="num">Investasi</th><th class="num">Biaya Operasional</th><th class="num">Total Pengeluaran</th></tr></thead><tbody>'+rows.map(function(x){var op=n(x.fixed)+n(x.variable),inv=n(x.investment),v=x.hasData;return'<tr'+(v?'':' class="ad5-no-data"')+'><td><b>'+esc(monthLabel(x.period))+'</b></td><td class="num">'+(v?money(x.fixed):'—')+'</td><td class="num">'+(v?money(x.variable):'—')+'</td><td class="num">'+(v?money(inv):'—')+'</td><td class="num">'+(v?money(op):'—')+'</td><td class="num"><b>'+(v?money(op+inv):'—')+'</b></td></tr>'}).join('')+'</tbody><tfoot><tr><th>Total 12 Bulan</th><th class="num">'+money(tf)+'</th><th class="num">'+money(tv)+'</th><th class="num">'+money(ti)+'</th><th class="num">'+money(tf+tv)+'</th><th class="num">'+money(tf+tv+ti)+'</th></tr></tfoot></table></div><small class="ad5-structure-note">Investasi ditampilkan terpisah dan tidak dijumlahkan ke Fix Cost maupun Variable Cost. Fix Cost mencakup karyawan/gaji, sewa, internet, langganan, Majoo; biaya lainnya masuk Variable Cost.</small>';
}
function costStructureInfographic(){
 var row=S.monthlyStructure.find(function(x){return x.period===S.period&&x.hasData});
 if(!row)return'<div class="ad5-costmix-empty">Belum ada riwayat struktur biaya untuk bulan ini.</div>';
 var parts=[{label:'Fix Cost',value:n(row.fixed),color:'#176b55',note:'Biaya tetap'},{label:'Variable Cost',value:n(row.variable),color:'#d59a45',note:'Biaya variabel'},{label:'Investasi',value:n(row.investment),color:'#78958a',note:'Di luar biaya operasional'}],total=parts.reduce(function(a,x){return a+x.value},0);
 return'<div class="ad5-costmix-total"><span>Total pengeluaran</span><b>'+money(total)+'</b></div><div class="ad5-costmix-bars">'+parts.map(function(x){var pct=total?x.value/total*100:0;return'<div class="ad5-costmix-row"><div class="ad5-costmix-label"><span><i style="background:'+x.color+'"></i><b>'+x.label+'</b></span><strong>'+money(x.value)+'</strong></div><div class="ad5-costmix-track"><span style="width:'+pct.toFixed(2)+'%;background:'+x.color+'"></span></div><small>'+pct.toFixed(1)+'% · '+x.note+'</small></div>'}).join('')+'</div><div class="ad5-costmix-foot"><span>Biaya operasional</span><b>'+money(n(row.fixed)+n(row.variable))+'</b></div>';
}
function efficiencyAnalysisMarkup(){
 var row=S.monthlyStructure.find(function(x){return x.period===S.period&&x.hasData});
 if(!row)return'<div class="ad5-efficiency-empty">Data belum tersedia untuk menghitung analisis efisiensi periode ini.</div>';
 var fixed=n(row.fixed),variable=n(row.variable),investment=n(row.investment),operating=fixed+variable,total=operating+investment;
 if(total<=0)return'<div class="ad5-efficiency-empty">Belum ada nominal pengeluaran yang dapat dianalisis.</div>';
 var pct=function(v){return total?v/total*100:0},top=(S.chart||[]).slice().sort(function(a,b){return n(b.amount)-n(a.amount)}).slice(0,3);
 var topTotal=top.reduce(function(a,x){return a+n(x.amount)},0),topShare=operating?topTotal/operating*100:0;
 var dominant=fixed>=variable?'Fix Cost':'Variable Cost',dominantValue=Math.max(fixed,variable),dominantShare=operating?dominantValue/operating*100:0;
 var insight=operating<=0?'Belum ada biaya operasional; komposisi biaya belum dapat dibandingkan.':(dominant+' mendominasi biaya operasional sebesar '+dominantShare.toFixed(1)+'%. Ini menunjukkan area biaya terbesar yang perlu dipantau, bukan otomatis berarti pemborosan.');
 return'<div class="ad5-efficiency-total"><span>Total pengeluaran periode</span><b>'+money(total)+'</b><small>Biaya operasional '+money(operating)+' · Investasi '+money(investment)+'</small></div>'+
 '<div class="ad5-efficiency-metrics"><div><span>Fix Cost</span><b>'+money(fixed)+'</b><small>'+pct(fixed).toFixed(1)+'% dari total</small></div><div><span>Variable Cost</span><b>'+money(variable)+'</b><small>'+pct(variable).toFixed(1)+'% dari total</small></div><div><span>Investasi</span><b>'+money(investment)+'</b><small>'+pct(investment).toFixed(1)+'% dari total</small></div></div>'+
 '<div class="ad5-efficiency-insight"><b>Insight komposisi</b><p>'+esc(insight)+'</p></div>'+
 (top.length?'<div class="ad5-efficiency-top"><b>Kontributor biaya terbesar</b>'+top.map(function(x){var share=operating?n(x.amount)/operating*100:0;return'<div><span>'+esc(x.category||'Kategori')+'</span><strong>'+money(x.amount)+'</strong><small>'+share.toFixed(1)+'% dari biaya operasional</small></div>'}).join('')+'<small>Top '+top.length+' kategori menyumbang '+topShare.toFixed(1)+'% biaya operasional berdasarkan data kategori yang tersedia.</small></div>':'<div class="ad5-efficiency-empty">Rincian kategori belum tersedia.</div>')+
 '<small class="ad5-structure-note">Analisis berdasarkan klasifikasi transaksi periode terpilih. Investasi dipisahkan dari biaya operasional. Penilaian efisiensi memerlukan target anggaran atau pembanding periode setara.</small>';
}
function detailTable(){
 if(S.detailLoading)return'<div class="ad5-empty">Memuat detail transaksi…</div>';
 if(S.detailError)return'<div class="ad5-error">'+esc(S.detailError)+'</div>';
 if(!S.detail.length)return'<div class="ad5-empty">Tidak ada transaksi Pengeluaran pada periode ini.</div>';
 var total=S.detail.reduce(function(a,x){return a+n(x.total_amount)},0),investment=S.detail.filter(function(x){return x.cost_type==='investment'}).reduce(function(a,x){return a+n(x.total_amount)},0),operating=total-investment;
 return'<div class="ad5-detail-totals"><span>Operasional <b>'+money(operating)+'</b></span><span>Investasi terpisah <b>'+money(investment)+'</b></span><span>Total <b>'+money(total)+'</b></span></div><div class="ad5-table-wrap"><table class="ad5-table"><thead><tr><th>Tanggal</th><th>Item / Biaya</th><th>Kategori</th><th>Kelompok</th><th>Sumber</th><th>Nominal</th><th>Status</th></tr></thead><tbody>'+
 S.detail.map(function(x){var group=x.cost_type==='investment'?'Investasi':(x.cost_type==='fixed'?'Fix Cost':'Variable Cost');return'<tr><td>'+esc(dateLabel(x.purchase_date))+'</td><td><b>'+esc(x.item_name||'—')+'</b><small>'+esc(x.notes||'')+'</small></td><td>'+esc(x.expense_category||'Administrasi')+'</td><td>'+esc(group)+'</td><td>'+esc(x.source_section||'Transaksi')+'</td><td class="num"><b>'+esc(money(x.total_amount))+'</b></td><td><span class="ad5-pill '+(x.journal_status==='posted'?'ok':'warn')+'">'+esc(x.journal_status||'—')+'</span></td></tr>'}).join('')+
 '</tbody></table></div>';
}
function modalMarkup(){
 if(!S.detailOpen)return'';
 return'<div class="ad5-modal-backdrop" data-ad5-close="1"><section class="ad5-modal" role="dialog" aria-modal="true" aria-labelledby="ad5ModalTitle"><div class="ad5-modal-head"><div><div class="ad5-eyebrow">DETAIL PENGELUARAN</div><h3 id="ad5ModalTitle">'+esc(monthLabel(S.period))+'</h3><p>Rincian transaksi non-stock yang dirutekan dari Pembelian dan tersinkron ke Keuangan.</p></div><button type="button" class="ad5-close" data-ad5-close="1" aria-label="Tutup">×</button></div><div class="ad5-modal-body">'+detailTable()+'</div></section></div>';
}
function render(){
 var h=getHost();if(!h)return;ensureCss();
 // The analytics/upload module owns this subtree. Preserve its live DOM across report rerenders.
 var preservedUpload=h.querySelector('.ad6-wrap');
 var v=S.overview||{},sync=v.sync_ok===true,opsMode=S.opsMode;
 h.innerHTML='<section class="ad5-shell">'+
   '<div class="ad5-head"><div><div class="ad5-eyebrow">PENGELUARAN · '+esc(cutLabel())+'</div><h2>Pengeluaran</h2><p>Ringkasan dari Workbook Excel B OPERASIONAL; riwayat terpisah dari jurnal dan stok.</p></div><div class="ad5-period"><label><span>Bulan</span><select id="ad5Period" data-month-filter="administrasi">'+periodOptions()+'</select></label></div></div>'+
   (S.error?'<div class="ad5-error">'+esc(S.error)+'</div>':'')+
   '<div class="ad5-cards">'+
     card('Total Pengeluaran',S.loading&&!S.overview?'…':money(v.admin_amount),n(v.admin_rows).toLocaleString('id-ID')+' transaksi','total')+
     card('Kategori',S.loading&&!S.overview?'…':n(v.category_count).toLocaleString('id-ID'),'kategori pengeluaran','category')+
     card('Transaksi',S.loading&&!S.overview?'…':n(v.admin_rows).toLocaleString('id-ID'),cutLabel(),'rows')+
     card(opsMode?'Sumber Data':'Sinkron Keuangan',S.loading&&!S.overview?'…':(opsMode?'TERSIMPAN':(sync?'OK':'Periksa')),opsMode?'riwayat operasional tersimpan':(sync?'jurnal sesuai sumber':'butuh rekonsiliasi'),opsMode?'sync':(sync?'sync':'warn'))+
   '</div>'+
   '<div class="ad5-grid"><div class="ad5-left-stack"><article class="ad5-panel ad5-composition-panel"><div class="ad5-panel-head"><div><h3>Komposisi Pengeluaran</h3><p>Nominal per kategori pada periode terpilih.</p></div></div>'+chartMarkup()+'</article><article class="ad5-panel ad5-trend-panel"><div class="ad5-panel-head"><div><h3>Tren Pengeluaran Bulanan (Akumulasi)</h3><p>Akumulasi pengeluaran berjalan selama 12 bulan.</p></div></div>'+cumulativeTrendMarkup()+'</article></div><div class="ad5-right-stack"><article class="ad5-panel ad5-costmix-panel"><div class="ad5-panel-head"><div><h3>Struktur Biaya Periode</h3><p>Proporsi Fix Cost, Variable Cost, dan Investasi pada bulan terpilih.</p></div></div>'+costStructureInfographic()+'</article><article class="ad5-panel ad5-structure-panel"><div class="ad5-panel-head"><div><h3>Analisis Efisiensi Pengeluaran</h3><p>Komposisi biaya dan kontributor terbesar pada periode terpilih.</p></div></div>'+efficiencyAnalysisMarkup()+'</article></div></div>'+
   '<div class="ad5-cta"><div><b>'+n(v.admin_rows).toLocaleString('id-ID')+' transaksi · '+esc(monthLabel(S.period))+'</b><span>Detail transaksi tidak memenuhi halaman utama.</span></div><button type="button" class="primary" data-ad5-detail="1">Lihat Detail Pengeluaran</button></div>'+
   modalMarkup()+
 '</section>';
 if(preservedUpload){var shell=h.querySelector('.ad5-shell'),cta=shell&&shell.querySelector('.ad5-cta');if(cta)cta.after(preservedUpload);else if(shell)shell.appendChild(preservedUpload)}
 bind(h);
}
async function loadPeriods(){
 // The RPC is an optimization, not a hard dependency. If its authorization or
 // availability fails, derive the period catalog from the same-brand source tables.
 var base=[],q=null;try{q=await db().rpc('get_ui_period_catalog_fast_v1',{p_brand:BRAND,p_module:'administrasi'});if(q&&!q.error&&Array.isArray(q.data))base=q.data}catch(_){}
 var results=await Promise.all([db().from('offline_ops_history').select('source_period').eq('brand_id',BRAND).order('source_period',{ascending:false}).limit(2000),db().from('expenses').select('expense_date').eq('brand_id',BRAND).order('expense_date',{ascending:false}).limit(5000)]),ops=results[0],exp=results[1];if(ops.error&&exp.error&&!base.length)throw new Error('Tidak dapat membaca sumber periode operasional maupun transaksi: '+ops.error.message+'; '+exp.error.message);var seen={};base.forEach(function(x){var k=key(x.period_start||x.period_key);if(k)seen[k]=x});(ops.data||[]).forEach(function(x){var k=key(x.source_period);if(k&&!seen[k])seen[k]={period_start:k+'-01'} });(exp.data||[]).forEach(function(x){var k=key(x.expense_date);if(k&&!seen[k])seen[k]={period_start:k+'-01'} });S.periods=Object.keys(seen).sort().reverse().map(function(k){return seen[k]});
 var selectedEl=getHost()&&getHost().querySelector('#ad5Period'),globalPeriod=document.getElementById('ad5Period');var selected=S.period||key(selectedEl&&selectedEl.value)||key(globalPeriod&&globalPeriod.value);if(selected&&S.periods.some(function(x){return key(x.period_start||x.period_key)===selected}))S.period=selected;else if(selected&&!S.periods.length)S.period=selected;else if(!selected)S.period=S.periods.length?key(S.periods[0].period_start||S.periods[0].period_key):'';
}
function latestOpsByMonth(rows){
 var files={};
 (rows||[]).forEach(function(x){
   var p=key(x.source_period),file=String(x.source_file||'');
   if(!p||!file)return;
   var d=x.raw_data||{},stamp=String(d.imported_at||x.created_at||'');
   var id=p+'|'+file;
   if(!files[id])files[id]={period:p,file:file,time:stamp,rows:[]};
   if(stamp>files[id].time)files[id].time=stamp;
   files[id].rows.push(x);
 });
 var latest={};
 Object.keys(files).forEach(function(id){
   var item=files[id],old=latest[item.period];
   if(!old||item.time>old.time||(item.time===old.time&&item.file>old.file))latest[item.period]=item;
 });
 var result={};
 Object.keys(latest).forEach(function(p){result[p]=latest[p].rows});
 return result;
}
function rememberGood(){S.lastGood={period:S.period,overview:S.overview,chart:S.chart.slice(),trend:S.trend.slice(),monthlyStructure:S.monthlyStructure.slice(),detail:S.detail.slice(),opsMode:S.opsMode};}
function restoreGood(){if(!S.lastGood)return false;S.period=S.lastGood.period;S.dataPeriod=S.lastGood.period;S.overview=S.lastGood.overview;S.chart=S.lastGood.chart.slice();S.trend=S.lastGood.trend.slice();S.monthlyStructure=S.lastGood.monthlyStructure.slice();S.detail=S.lastGood.detail.slice();S.opsMode=S.lastGood.opsMode;return true;}
async function loadSummary(force){
 if(S.loading&&!force)return;var seq=++S.seq;S.loading=true;S.error='';if(!S.lastGood||S.dataPeriod===S.period)render();
 try{
   if(!S.periods.length||force)await loadPeriods();
   if(seq!==S.seq)return;
   if(!S.period){var selectedEl=getHost()&&getHost().querySelector('#ad5Period'),globalPeriod=document.getElementById('ad5Period');S.period=key(selectedEl&&selectedEl.value)||key(globalPeriod&&globalPeriod.value)}if(!S.period){S.overview=null;S.chart=[];return}
   var month=S.period+'-01',monthEnd=new Date(Date.UTC(Number(S.period.slice(0,4)),Number(S.period.slice(5,7)),0)).toISOString().slice(0,10);
   var trendStart=new Date(Date.UTC(Number(S.period.slice(0,4)),Number(S.period.slice(5,7))-12,1)).toISOString().slice(0,10);
   var pair=await Promise.all([
     db().from('ui_administration_overview_v1').select('*').eq('brand_id',BRAND).eq('period_month',month).limit(1),
     db().from('ui_administration_category_chart_v1').select('category,admin_rows,amount').eq('brand_id',BRAND).eq('period_month',month).order('amount',{ascending:false}),
     db().from('ui_administration_detail_v1').select('period_month,item_name,expense_category,total_amount').eq('brand_id',BRAND).gte('period_month',trendStart).lte('period_month',month).order('period_month',{ascending:true}),
     db().from('offline_ops_history').select('source_period,source_file,section,item_name,amount,raw_data,created_at').eq('brand_id',BRAND).gte('source_period',trendStart).lte('source_period',month).order('source_period',{ascending:true}).limit(5000),
     db().from('expenses').select('expense_date,category,amount,notes,status').eq('brand_id',BRAND).gte('expense_date',trendStart).lte('expense_date',monthEnd).order('expense_date',{ascending:true}).limit(5000)
   ]);
   if(seq!==S.seq)return;
   if(pair[3].error&&pair[4].error)throw new Error('Kedua sumber transaksi gagal dibaca: '+pair[3].error.message+'; '+pair[4].error.message);
   var opsRows=pair[3].data||[],opsByMonth=latestOpsByMonth(opsRows),expenseRows=pair[4].data||[];S.opsMode=(opsByMonth[S.period]||[]).length>0;
   S.overview=pair[0].data&&pair[0].data[0]?pair[0].data[0]:null;S.chart=pair[1].data||[];
   var monthly={},structure={};(pair[2].data||[]).forEach(function(x){var p=key(x.period_month);if(!p)return;var amount=n(x.total_amount);monthly[p]=(monthly[p]||0)+amount;if(!structure[p])structure[p]={period:p,fixed:0,variable:0,investment:0,hasData:true};structure[p].hasData=true;if(fixedCost(x.item_name,x.expense_category))structure[p].fixed+=amount;else structure[p].variable+=amount});
   var expenseByPeriod={};expenseRows.forEach(function(x){var p=key(x.expense_date);if(!p)return;var amount=n(x.amount),cat=expenseCategoryLabel(x.category);monthly[p]=(monthly[p]||0)+amount;if(!structure[p])structure[p]={period:p,fixed:0,variable:0,investment:0,hasData:true};structure[p].hasData=true;if(fixedCost(x.category,x.notes))structure[p].fixed+=amount;else structure[p].variable+=amount;if(!expenseByPeriod[p])expenseByPeriod[p]={rows:0,amount:0,categories:{}};expenseByPeriod[p].rows++;expenseByPeriod[p].amount+=amount;expenseByPeriod[p].categories[cat]=(expenseByPeriod[p].categories[cat]||0)+amount});
   var currentExpense=expenseByPeriod[S.period];if(currentExpense){var catMap={};S.chart.forEach(function(x){catMap[x.category]={category:x.category,admin_rows:n(x.admin_rows),amount:n(x.amount)}});Object.keys(currentExpense.categories).forEach(function(k){if(!catMap[k])catMap[k]={category:k,admin_rows:0,amount:0};catMap[k].amount+=currentExpense.categories[k];catMap[k].admin_rows+=expenseRows.filter(function(x){return key(x.expense_date)===S.period&&expenseCategoryLabel(x.category)===k}).length});S.chart=Object.keys(catMap).map(function(k){return catMap[k]}).sort(function(a,b){return b.amount-a.amount});var base=S.overview||{admin_amount:0,admin_rows:0,category_count:0,sync_ok:false};S.overview={admin_amount:n(base.admin_amount)+currentExpense.amount,admin_rows:n(base.admin_rows)+currentExpense.rows,category_count:S.chart.length,sync_ok:base.sync_ok===true};S.detail=expenseRows.filter(function(x){return key(x.expense_date)===S.period}).map(function(x){var note=String(x.notes||'');return{purchase_date:x.expense_date,item_name:note.split(' | ')[0]||expenseCategoryLabel(x.category),expense_category:expenseCategoryLabel(x.category),total_amount:n(x.amount),cost_type:fixedCost(x.category,note)?'fixed':'variable',source_section:'Pengeluaran',notes:note,journal_status:x.status||'recorded'}})}
   Object.keys(opsByMonth).forEach(function(p){var rr=opsByMonth[p],total=rr.reduce(function(a,x){return a+n(x.amount)},0),cat={};monthly[p]=total;structure[p]={period:p,fixed:0,variable:0};structure[p].investment=0;structure[p].hasData=true;rr.forEach(function(x){var d=x.raw_data||{},catName=d.category_label||x.item_name||'Operasional',v=n(x.amount);if(!cat[catName])cat[catName]={category:catName,admin_rows:0,amount:0};cat[catName].admin_rows++;cat[catName].amount+=v;if(d.cost_type==='fixed'||d.cost_type==='tetap')structure[p].fixed+=v;else if(d.cost_type==='investment'||d.cost_type==='investasi')structure[p].investment+=v;else structure[p].variable+=v});if(p===S.period){S.overview={admin_amount:total,admin_rows:rr.length,category_count:Object.keys(cat).length,sync_ok:false};S.chart=Object.keys(cat).map(function(k){return cat[k]}).sort(function(a,b){return b.amount-a.amount});S.detail=rr.map(function(x){var d=x.raw_data||{};return{purchase_date:null,item_name:d.item_label||x.item_name,expense_category:d.category_label||x.section,total_amount:n(x.amount),cost_type:d.cost_type||'variable',source_section:x.section,payment_method:'Workbook Operasional',notes:d.source_amount_column||'Sumber workbook',journal_status:'Riwayat'}})}});
   S.dataPeriod=S.period;var end=new Date(Date.UTC(Number(S.period.slice(0,4)),Number(S.period.slice(5,7))-1,1)),running=0;S.trend=[];S.monthlyStructure=[];
   for(var ti=11;ti>=0;ti--){var d=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-ti,1)),p=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'),amount=monthly[p]||0;running+=amount;S.trend.push({period:p,total:amount,cumulative:running,hasData:Object.prototype.hasOwnProperty.call(monthly,p)});S.monthlyStructure.push(structure[p]||{period:p,fixed:0,variable:0,investment:0,hasData:false})}rememberGood();
 }catch(e){if(seq!==S.seq)return;if(S.dataPeriod!==S.period)restoreGood();S.error='Gagal memuat periode yang dipilih: '+(e&&e.message?e.message:String(e))+(S.dataPeriod?' · Data terakhir yang berhasil dimuat tetap ditampilkan.':'')}
 finally{if(seq===S.seq){S.loading=false;render()}}
}
async function loadDetail(){
 if(!S.period||S.detailLoading)return;S.detailLoading=true;S.detailError='';S.detail=[];render();
 try{
   if(S.opsMode){var oq=await db().from('offline_ops_history').select('source_period,source_file,section,item_name,amount,raw_data,created_at').eq('brand_id',BRAND).eq('source_period',S.period+'-01').order('created_at',{ascending:false});if(oq.error)throw oq.error;var chosen=latestOpsByMonth(oq.data||[]),latestRows=chosen[S.period]||[];S.detail=latestRows.map(function(x){var d=x.raw_data||{};return{purchase_date:null,item_name:d.item_label||x.item_name,expense_category:d.category_label||x.section,total_amount:n(x.amount),cost_type:d.cost_type||'variable',source_section:x.section,notes:d.source_amount_column||'Workbook Operasional',journal_status:'Riwayat'}})}else{var pair=await Promise.all([db().from('ui_administration_detail_v1').select('*').eq('brand_id',BRAND).eq('period_month',S.period+'-01').order('purchase_date',{ascending:false}),db().from('expenses').select('expense_date,category,amount,notes,status').eq('brand_id',BRAND).gte('expense_date',S.period+'-01').lte('expense_date',new Date(Date.UTC(Number(S.period.slice(0,4)),Number(S.period.slice(5,7)),0)).toISOString().slice(0,10)).order('expense_date',{ascending:false})]);if(pair[0].error)throw pair[0].error;if(pair[1].error)throw pair[1].error;S.detail=(pair[0].data||[]).concat((pair[1].data||[]).map(function(x){var note=String(x.notes||'');return{purchase_date:x.expense_date,item_name:note.split(' | ')[0]||expenseCategoryLabel(x.category),expense_category:expenseCategoryLabel(x.category),total_amount:n(x.amount),cost_type:fixedCost(x.category,note)?'fixed':'variable',source_section:'Pengeluaran',notes:note,journal_status:x.status||'recorded'}}))}
 }catch(e){S.detailError=e&&e.message?e.message:String(e)}
 finally{S.detailLoading=false;render()}
}
function bind(h){
 h.onclick=function(e){
   var close=e.target&&e.target.closest?e.target.closest('[data-ad5-close]'):null;
   if(close&&(e.target===close||close.classList.contains('ad5-close'))){S.detailOpen=false;render();return}
   var detail=e.target&&e.target.closest?e.target.closest('[data-ad5-detail]'):null;
   if(detail){S.detailOpen=true;loadDetail();return}
 };
 h.onchange=function(e){
   if(e.target&&e.target.id==='ad5Period'){S.period=key(e.target.value);S.detail=[];S.detailOpen=false;loadSummary(false)}
 };
 h.onkeydown=function(e){if(e.key==='Escape'&&S.detailOpen){S.detailOpen=false;render()}};
}
async function mount(o){
 S.hostId=o&&o.hostId?String(o.hostId):'administrasi';
 var h=getHost();if(!h||h.classList.contains('hidden'))return;ensureCss();
 var periodInput=document.getElementById('ad5Period');if(!S.period&&periodInput)S.period=key(periodInput.value);if(S.period&&!S.periods.length)S.periods=[{period_start:S.period+'-01'}];
 if(S.loading)return;
 if(S.dataPeriod===S.period&&!(o&&o.force)){render();return}
 await loadSummary(!!(o&&o.force));
}
function canSyncReport(){var h=getHost(),c=window.__HASNARIA_CONTEXT,s=window.__HASNARIA_DATA_SYNC;return!!(h&&!h.classList.contains('hidden')&&c&&c.role==='owner'&&h.querySelector('.ad5-shell')&&!S.detailOpen&&!S.detailLoading&&s&&s.canRefresh(h,'#ad5Period'))}
async function syncReport(){
 if(S.loading||S.syncing||!db()||!canSyncReport())return;
 if(!S.period){var selected=getHost()&&getHost().querySelector('#ad5Period'),globalPeriod=document.getElementById('ad5Period');S.period=key(selected&&selected.value)||key(globalPeriod&&globalPeriod.value)||key(S.periods[0]&&(S.periods[0].period_start||S.periods[0].period_key));}
 if(!S.period){try{await loadPeriods();}catch(e){return;}}
 if(!S.period)return;
 // Operational workbook history is the canonical source for this period. Do not let the
 // legacy journal-backed overview/chart overwrite a correctly rendered operational report
 // during background refresh; that caused the cards and category chart to revert to zero.
 if(S.opsMode)return;
 var p=S.period,seq=S.seq,c=window.__HASNARIA_CONTEXT,h=getHost(),root=h.querySelector('.ad5-shell');S.syncing=true;
 try{
   var all=await Promise.all([
     db().from('ui_administration_overview_v1').select('*').eq('brand_id',BRAND).eq('period_month',p+'-01').limit(1),
     db().from('ui_administration_category_chart_v1').select('category,admin_rows,amount').eq('brand_id',BRAND).eq('period_month',p+'-01').order('amount',{ascending:false}),
     db().rpc('get_ui_period_catalog_fast_v1',{p_brand:BRAND,p_module:'administrasi'})
   ]);
   if(seq!==S.seq||S.loading||p!==S.period||c!==window.__HASNARIA_CONTEXT||h!==getHost()||root!==h.querySelector('.ad5-shell')||!canSyncReport())return;
   all.forEach(function(r){if(r.error)throw r.error});
   var overview=all[0].data&&all[0].data[0]||null,chart=all[1].data||[],periods=all[2].data||[];
   if(!periods.some(function(x){return key(x.period_start||x.period_key)===p})){
     var selected=S.periods.find(function(x){return key(x.period_start||x.period_key)===p});
     periods=periods.concat([selected||{period_start:p+'-01'}]);
   }
   var oldOverview=S.overview||{},nextOverview=overview||{},changed=!!S.overview&&(n(oldOverview.admin_amount)!==n(nextOverview.admin_amount)||n(oldOverview.admin_rows)!==n(nextOverview.admin_rows)||n(oldOverview.category_count)!==n(nextOverview.category_count));
   S.overview=overview;S.chart=chart;S.periods=periods;S.detail=[];S.detailError='';S.error='';
   if(changed)render();
 }finally{S.syncing=false}
}
function registerSync(){var s=window.__HASNARIA_DATA_SYNC;if(s)s.register('owner-administration-report',syncReport)}
registerSync();window.addEventListener('hasnaria:data-sync-ready',registerSync);
window.__HASNARIA_ADMIN_V2={mount:mount};
window.__HASNARIA_ADMIN_V1=window.__HASNARIA_ADMIN_V2;
})();
