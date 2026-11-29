(function(){
'use strict';
if(window.__HASNARIA_ADMIN_ANALYTICS_V1&&window.__HASNARIA_ADMIN_ANALYTICS_V1.version===2)return;
var BRAND='a36d4b4f-3ccc-4a78-8aeb-b868f0407ea4',HOST='administrasi',M=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var S={seq:0,rows:[],trend:[],period:'',periods:[],file:'',fileObj:null,preview:[],error:'',notice:'',busy:false};
function db(){return window.__HASNARIA_DB}
function clean(v){return String(v==null?'':v).trim().replace(/\s+/g,' ')}
function n(v){if(typeof v==='number')return Number.isFinite(v)?v:0;var s=String(v==null?'':v).replace(/rp/ig,'').replace(/\s/g,'').replace(/\./g,'').replace(',','.').replace(/[^0-9.-]/g,'');var x=Number(s);return Number.isFinite(x)?x:0}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){return'Rp '+Math.round(n(v)).toLocaleString('id-ID')}
function monthLabel(p){var m=+(String(p||'').slice(5,7));return M[m-1]+' '+String(p).slice(0,4)}
function monthFromName(name){var s=String(name||'').toUpperCase(),months=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];for(var i=0;i<months.length;i++){if(s.indexOf(months[i])>=0){var y=s.match(/20\d{2}/);if(y)return y[0]+'-'+String(i+1).padStart(2,'0')+'-01'}}var m=s.match(/(20\d{2})[-_ ](0?[1-9]|1[0-2])/);return m?m[1]+'-'+String(m[2]).padStart(2,'0')+'-01':''}
function classify(item){var s=clean(item).toUpperCase();if(/BIAYA KARYAWAN|GAJI|SEWA|INTERNET|LANGGANAN|MAJOO|ADMINISTRASI/.test(s))return'tetap';return'variabel'}
function latestRows(rows){
 var files={};rows.forEach(function(r){var p=String(r.source_period||'').slice(0,7),f=String(r.source_file||''),t=String(r.raw_data&&r.raw_data.imported_at||r.created_at||'');if(!p||!f)return;var k=p+'|'+f;if(!files[k]||t>files[k].time)files[k]={period:p,file:f,time:t,rows:[]};files[k].rows.push(r)});
 var chosen={};Object.keys(files).forEach(function(k){var f=files[k],old=chosen[f.period];if(!old||f.time>old.time)chosen[f.period]=f});
 return chosen;
}
function groupRows(rows){var map={};rows.forEach(function(r){var d=r.raw_data||{},label=clean(d.item_label||r.item_name||'Pengeluaran'),k=label;map[k]=(map[k]||0)+n(r.amount)});return Object.keys(map).map(function(k){return{label:k,value:map[k],count:rows.filter(function(r){var d=r.raw_data||{};return clean(d.item_label||r.item_name||'Pengeluaran')===k}).length}}).sort(function(a,b){return b.value-a.value})}
function pieSvg(cats){
 if(!cats.length)return'<div class="ad6-empty">Belum ada komponen pengeluaran pada bulan ini.</div>';
 var colors=['#176b55','#d59a45','#78958a','#a9c9bc','#8a79a9','#d17b65','#5b8fb9','#b5a36b','#6c7f91','#b77b9a'],total=cats.reduce(function(a,x){return a+x.value},0),cx=100,cy=100,r=82,angle=-Math.PI/2,paths=[];
 cats.forEach(function(x,i){
  var share=total?x.value/total:0,next=angle+share*Math.PI*2,color=colors[i%colors.length],path='';
  if(share>=.999999)path='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+color+'"/>';
  else if(share>0){var x1=cx+r*Math.cos(angle),y1=cy+r*Math.sin(angle),x2=cx+r*Math.cos(next),y2=cy+r*Math.sin(next),large=share>.5?1:0;path='<path d="M '+cx+' '+cy+' L '+x1.toFixed(2)+' '+y1.toFixed(2)+' A '+r+' '+r+' 0 '+large+' 1 '+x2.toFixed(2)+' '+y2.toFixed(2)+' Z" fill="'+color+'" stroke="#fff" stroke-width="1.5"><title>'+esc(x.label)+' · '+money(x.value)+' · '+(share*100).toFixed(1)+'%</title></path>'}
  paths.push(path);angle=next;
 });
 var legend=cats.map(function(x,i){var pct=total?x.value/total*100:0;return'<div class="ad6-legend-item"><i style="background:'+colors[i%colors.length]+'"></i><span>'+esc(x.label)+'</span><b>'+money(x.value)+'</b><small>'+pct.toFixed(1)+'%</small></div>'}).join('');
 return'<div class="ad6-pie-layout"><svg class="ad6-pie-svg" viewBox="0 0 200 200" role="img" aria-label="Komposisi seluruh komponen pengeluaran bulan terpilih">'+paths.join('')+'<circle cx="100" cy="100" r="47" fill="#fff"/><text x="100" y="94" text-anchor="middle" fill="#718179" font-size="9">TOTAL</text><text x="100" y="111" text-anchor="middle" fill="#173f34" font-size="11" font-weight="700">'+esc(money(total))+'</text></svg><div class="ad6-legend">'+legend+'</div></div>';
}
function cumulativeRows(rows,period){
 var end=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7))-1,1)),map={};
 rows.forEach(function(r){map[r.period]=n(r.total)});
 var out=[],running=0;
 for(var i=11;i>=0;i--){var d=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-i,1)),p=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'),monthly=map[p]||0;running+=monthly;out.push({period:p,total:monthly,cumulative:running})}
 return out;
}
function trendSvg(rows){
 if(!rows.length)return'<div class="ad6-empty">Belum ada histori pengeluaran tersimpan untuk membentuk tren kumulatif.</div>';
 var W=760,H=210,L=82,R=20,T=18,B=36,max=Math.max.apply(null,rows.map(function(x){return x.cumulative}).concat([1]))*1.12,x=function(i){return L+(rows.length===1?0:i*(W-L-R)/(rows.length-1))},y=function(v){return T+(H-T-B)*(1-v/max)},g=[];
 [0,.25,.5,.75,1].forEach(function(t){var yy=y(max*t);g.push('<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e7efeb"/><text x="'+(L-9)+'" y="'+(yy+3)+'" text-anchor="end" fill="#718179" font-size="9">'+esc(Math.round(max*t).toLocaleString('id-ID'))+'</text>')});
 var pts=rows.map(function(r,i){g.push('<text x="'+x(i)+'" y="'+(H-10)+'" text-anchor="middle" fill="#718179" font-size="9">'+esc(r.period.slice(5,7)+'/'+r.period.slice(2,4))+'</text>');return x(i)+','+y(r.cumulative)});
 return'<svg class="ad6-trend-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Tren kumulatif total pengeluaran per bulan"><g>'+g.join('')+'</g><polyline points="'+pts.join(' ')+'" fill="none" stroke="#176b55" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'+rows.map(function(r,i){return'<circle cx="'+x(i)+'" cy="'+y(r.cumulative)+'" r="4" fill="#176b55"><title>'+esc(monthLabel(r.period)+' · Pengeluaran bulan ini: '+money(r.total)+' · Kumulatif: '+money(r.cumulative))+'</title></circle>'}).join('')+'</svg><div class="ad6-trend-summary"><span>Pengeluaran bulan terakhir <b>'+money(rows[rows.length-1].total)+'</b></span><span>Total kumulatif 12 bulan <b>'+money(rows[rows.length-1].cumulative)+'</b></span></div>';
}
function previewMarkup(){
 if(!S.preview.length)return'<small class="ad6-hint">Pilih file Excel untuk membaca rincian sebelum disimpan.</small>';
 var sum=function(k){return S.preview.filter(function(x){return x.kind===k}).reduce(function(a,x){return a+x.amount},0)},total=sum('tetap')+sum('variabel')+sum('investasi');
 return'<div class="ad6-preview"><b>Pratinjau '+esc(S.file)+'</b><div class="ad6-preview-kpis"><span>Nominal aktual<strong>'+money(total)+'</strong></span><span>Tetap<strong>'+money(sum('tetap'))+'</strong></span><span>Variabel<strong>'+money(sum('variabel'))+'</strong></span><span>Investasi<strong>'+money(sum('investasi'))+'</strong></span></div><div class="ad6-preview-table"><table><thead><tr><th>Rincian</th><th>Kelompok</th><th>EST Omset</th><th>Nominal aktual</th></tr></thead><tbody>'+S.preview.map(function(x){return'<tr><td>'+esc(x.label)+'</td><td>'+({tetap:'Tetap',variabel:'Variabel',investasi:'Investasi'}[x.kind])+'</td><td>'+money(x.estimate)+'</td><td>'+money(x.amount)+'</td></tr>'}).join('')+'</tbody></table></div><small class="ad6-hint">EST hanya informasi pembanding. Total dihitung dari nominal aktual, bukan EST.</small></div>';
}
function render(host){
 var rows=S.rows,period=S.period,sum=function(k){return rows.filter(function(x){return x.kind===k}).reduce(function(a,x){return a+x.amount},0)},fixed=sum('tetap'),variable=sum('variabel'),investment=sum('investasi'),operating=fixed+variable,total=operating+investment,cats=groupRows(rows);
 var html='<section class="ad6-wrap"><div class="ad6-heading"><div><small>ANALISIS BIAYA · HASNARIA</small><h3>Struktur Pengeluaran</h3><p>Ringkasan nominal aktual dari seluruh komponen pada bulan terpilih.</p></div><b>'+esc(period?monthLabel(period):'Pilih periode')+'</b></div><div class="ad6-kpis"><article><small>Biaya Tetap</small><strong>'+money(fixed)+'</strong><span>'+(operating?fixed/operating*100:0).toFixed(1)+'% biaya operasi</span></article><article><small>Biaya Variabel</small><strong>'+money(variable)+'</strong><span>'+(operating?variable/operating*100:0).toFixed(1)+'% biaya operasi</span></article><article><small>Belanja Investasi</small><strong>'+money(investment)+'</strong><span>Terpisah dari biaya operasi</span></article><article><small>Total Pengeluaran</small><strong>'+money(total)+'</strong><span>'+rows.length+' rincian aktual</span></article></div><article class="ad6-panel"><h4>Komposisi Seluruh Komponen Pengeluaran</h4><p>Pie chart menampilkan semua item aktual pada '+esc(period?monthLabel(period):'bulan terpilih')+', termasuk promosi dan investasi.</p>'+pieSvg(cats)+'</article><article class="ad6-panel"><h4>Tren Kumulatif Total Pengeluaran per Bulan</h4><p>Akumulasi berjalan 12 bulan: setiap titik menjumlahkan pengeluaran bulan berjalan dan seluruh bulan sebelumnya dalam rentang grafik. Bulan tanpa upload bernilai nol.</p>'+trendSvg(cumulativeRows(S.trend,period||new Date().toISOString().slice(0,7)))+'</article><article class="ad6-upload"><div><small>UPLOAD EXCEL · V1</small><h4>Upload Rincian Pengeluaran</h4><p>Format workbook dengan sheet <b>B OPERASIONAL</b>. Data disimpan sebagai riwayat operasional, tanpa posting jurnal atau perubahan stok.</p></div><div class="ad6-actions"><input type="file" id="ad6File" accept=".xlsx,.xls" hidden><button type="button" id="ad6Choose" '+(S.busy?'disabled':'')+'>Pilih Excel</button><span>'+esc(S.file||'Belum ada file')+'</span></div><div id="ad6Result">'+(S.error?'<div class="ad6-error">'+esc(S.error)+'</div>':(S.notice?'<div class="ad6-success">'+esc(S.notice)+'</div>':previewMarkup()))+'</div><div class="ad6-save-row"><button type="button" id="ad6Save" '+(!S.preview.length||S.busy?'disabled':'')+'>'+(S.busy?'Menyimpan…':'Simpan Riwayat Pengeluaran')+'</button><small>Hanya Owner yang dapat menyimpan file.</small></div></article></section>';
 var wrap=document.createElement('div');wrap.innerHTML=html;var old=host.querySelector('.ad6-wrap');if(old)old.replaceWith(wrap.firstElementChild);else{var shell=host.querySelector('.ad5-shell');if(shell){var cta=shell.querySelector('.ad5-cta');if(cta)cta.after(wrap.firstElementChild);else shell.appendChild(wrap.firstElementChild)}}
 bind(host);
}
function bind(host){
 var choose=host.querySelector('#ad6Choose'),file=host.querySelector('#ad6File'),save=host.querySelector('#ad6Save');
 if(choose&&file)choose.onclick=function(){file.click()};
 if(file)file.onchange=async function(){var f=file.files&&file.files[0];if(!f)return;S.file=f.name;S.fileObj=f;S.error='';S.notice='';S.preview=[];S.busy=true;render(host);try{S.preview=await parseFile(f)}catch(e){S.error=e.message||String(e)}finally{S.busy=false;render(host)}};
 if(save)save.onclick=function(){saveFile(host)};
}
async function parseFile(file){
 if(!window.XLSX)throw Error('Parser Excel belum siap. Muat ulang halaman dan coba lagi.');
 var period=monthFromName(file.name)||S.period+'-01';if(!period||period==='-01')throw Error('Periode tidak ditemukan. Gunakan nama file seperti BIAYA OKTOBER 2026.xlsx atau pilih periode terlebih dahulu.');
 var buf=await file.arrayBuffer(),wb=XLSX.read(buf,{type:'array',cellDates:true}),sn=wb.SheetNames.find(function(x){return clean(x).toUpperCase()==='B OPERASIONAL'});if(!sn)throw Error('Sheet B OPERASIONAL tidak ditemukan.');
 var a=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:true}),out=[],side='';
 a.forEach(function(r,i){
  var sideHeader=clean(r[10]).toUpperCase();if(sideHeader.indexOf('PENGELUARAN PROMOSI')>=0)side='promosi';if(sideHeader.indexOf('BELANJA INVESTASI')>=0)side='investasi';
  var label=clean(r[1]),actual=n(r[3]),estimate=n(r[2]),rowNo=i+1;
  if(label&&label.toUpperCase()!=='JENIS'&&label.toUpperCase()!=='TOTAL'&&actual>0)out.push({label:label,section:'BIAYA OPERASIONAL',rowNo:rowNo,estimate:estimate,amount:actual,kind:classify(label)});
  var sideItem=clean(r[11]),sideAmount=n(r[12]);
  if(sideItem&&sideAmount>0)out.push({label:sideItem,section:side==='promosi'?'PENGELUARAN PROMOSI':'BELANJA INVESTASI',rowNo:rowNo,estimate:0,amount:sideAmount,kind:side==='investasi'?'investasi':'variabel'});
 });
 if(!out.length)throw Error('Tidak ada nominal aktual pada kolom D atau rincian promosi/investasi kolom M.');
 var seen={};out.forEach(function(x){var k=x.section+'|'+x.label;seen[k]=(seen[k]||0)+1;if(seen[k]>1)x.keyLabel=x.label+' · baris '+x.rowNo;else x.keyLabel=x.label});
 out.period=period;return out;
}
async function sha256(buf){if(!window.crypto||!crypto.subtle)throw Error('Browser tidak mendukung verifikasi SHA-256. Buka aplikasi melalui HTTPS dan coba lagi.');var h=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(h)).map(function(x){return x.toString(16).padStart(2,'0')}).join('')}
function isOwner(){return!!(window.__HASNARIA_CONTEXT&&window.__HASNARIA_CONTEXT.role==='owner')}
async function saveFile(host){
 if(S.busy||!S.preview.length)return;if(!isOwner()){S.error='Akses simpan hanya tersedia untuk Owner.';render(host);return}
 var file=S.fileObj;if(!file){S.error='File sumber tidak tersedia. Pilih ulang file Excel.';render(host);return}var p=S.preview.period||monthFromName(S.file);if(!p){S.error='Periode workbook tidak terbaca.';render(host);return}
 S.busy=true;S.error='';S.notice='';render(host);
 try{
  var file=S.fileObj;if(!file)throw Error('File sumber tidak tersedia. Pilih ulang file Excel.');
  var buf=await file.arrayBuffer(),hash=await sha256(buf),importedAt=new Date().toISOString(),sourceFile='operational-expense-v1:'+p+':'+hash;
  var rows=S.preview.map(function(x){return{brand_id:BRAND,source_period:p,source_file:sourceFile,section:x.section,item_name:x.keyLabel,amount:x.amount,quantity_text:null,notes:'Impor ringkasan pengeluaran · '+x.section,raw_data:{version:1,original_file:S.file,file_sha256:hash,imported_at:importedAt,source_sheet:'B OPERASIONAL',source_row:x.rowNo,item_label:x.label,estimate_omset:x.estimate,actual_amount:x.amount,source_amount_column:x.section==='BIAYA OPERASIONAL'?'D':'M',cost_type:x.kind}}});
  if(!db())throw Error('Koneksi database belum siap. Refresh halaman setelah login.');
  var result=await db().from('offline_ops_history').upsert(rows,{onConflict:'brand_id,source_file,section,item_name'});if(result.error)throw result.error;
  if(S.periods.indexOf(p)<0)S.periods.push(p);S.periods.sort().reverse();S.period=p.slice(0,7);
  var sel=host.querySelector('#ad5Period');if(sel&&!Array.from(sel.options).some(function(o){return o.value===S.period})){var op=document.createElement('option');op.value=S.period;op.textContent=monthLabel(S.period);sel.add(op)}
  if(sel)sel.value=S.period;
  S.file='';S.fileObj=null;S.preview=[];S.notice='File berhasil disimpan sebagai riwayat operasional. Jurnal dan stok tidak diubah.';
  await load(host);
 }catch(e){S.error='Gagal menyimpan file: '+(e&&e.message||e)}
 finally{S.busy=false;render(host)}
}
async function load(host){
 if(!db()||!host||!host.querySelector('#ad5Period'))return;var sel=host.querySelector('#ad5Period'),p=S.period||sel.value;if(!p)return;S.period=p;var seq=++S.seq;
 try{
  var periods=await db().from('offline_ops_history').select('source_period').eq('brand_id',BRAND).order('source_period',{ascending:false}).limit(2000);if(periods.error)throw periods.error;
  var seen={};(periods.data||[]).forEach(function(x){var k=String(x.source_period||'').slice(0,7);if(k)seen[k]=true});S.periods=Object.keys(seen).sort().reverse();
  S.periods.forEach(function(k){if(!Array.from(sel.options).some(function(o){return o.value===k})){var o=document.createElement('option');o.value=k;o.textContent=monthLabel(k);sel.add(o)}});if(S.period&&Array.from(sel.options).some(function(o){return o.value===S.period}))sel.value=S.period;
  if(!sel.value&&S.periods.length){sel.value=S.periods[0];p=sel.value;S.period=p}
  var start=new Date(Date.UTC(Number(p.slice(0,4)),Number(p.slice(5,7))-12,1)).toISOString().slice(0,10);
  var data=await db().from('offline_ops_history').select('source_period,source_file,section,item_name,amount,raw_data,created_at').eq('brand_id',BRAND).gte('source_period',start).lte('source_period',p+'-01').order('source_period',{ascending:false}).limit(5000);
  if(seq!==S.seq)return;if(data.error)throw data.error;
  var chosen=latestRows(data.data||{});S.rows=(chosen[p]&&chosen[p].rows||[]).map(function(r){var d=r.raw_data||{};return{label:d.item_label||r.item_name,amount:n(r.amount),kind:d.cost_type||'variabel',section:r.section,estimate:n(d.estimate_omset)}});
  S.trend=Object.keys(chosen).sort().map(function(k){return{period:k,total:chosen[k].rows.reduce(function(a,r){return a+n(r.amount)},0)}}).slice(-12);
  render(host);
 }catch(e){if(seq!==S.seq)return;S.error='Analisis belum dapat dimuat: '+(e.message||e);S.notice='';render(host)}
}
function mount(){var host=document.getElementById(HOST);if(!host||!host.querySelector('.ad5-shell'))return;if(!host.querySelector('.ad6-wrap'))load(host)}
function init(){var mo=new MutationObserver(function(){mount()});mo.observe(document.body,{childList:true,subtree:true});document.addEventListener('change',function(e){if(e.target&&e.target.id==='ad5Period'){var h=document.getElementById(HOST);if(h){S.period=e.target.value;load(h)}}});mount()}
window.__HASNARIA_ADMIN_ANALYTICS_V1={version:3,mount:mount,refresh:mount,parseFile:parseFile};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();