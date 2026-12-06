const assert = require('assert/strict');
const path = require('path');
const vm = require('vm');
const { buildCanonicalSalesRuntime } = require('../scripts/build-sales-runtime');
const brand = 'a36d4b4f-3ccc-4a78-8aeb-b868f0407ea4';
const tick = () => new Promise(resolve => setImmediate(resolve));
const jwt = user => 'test.' + Buffer.from(JSON.stringify({ sub: user, exp: 4000000000 })).toString('base64url') + '.signature';
const metric = revenue => [{ metric_date: '2026-10-01', cash_revenue: revenue, transactions: 2, notes: '', brand_id: brand }];
function setup() {
 let hidden=false, safe=true, token=jwt('owner'), handler, renders=0, html='';
 const board={get innerHTML(){return html;},set innerHTML(v){html=v;renders++;}};
 const requests=[],events={},month={value:'2026-10'};
 const host={classList:{contains:n=>n==='hidden'&&hidden},querySelector:s=>s==='.sale-board'?board:s==='#sbMonth'?month:null,querySelectorAll:()=>[],contains:t=>t===month};
 const document={getElementById:id=>id==='sales'?host:id==='app'?{classList:{contains:()=>false}}:id==='sales-board-css'?{}:null,addEventListener(n,cb){(events[n]||(events[n]=[])).push(cb);}};
 const coordinator={register(n,cb){assert.equal(n,'owner-sales');handler=cb;},canRefresh(){return safe;}};
 const window={HASNARIA_SB:'https://test.invalid',HASNARIA_KEY:'public-test-key',__HASNARIA_CONTEXT:{role:'owner',userId:'owner',brandId:brand},__HASNARIA_GET_ACCESS_TOKEN:async()=>token,addEventListener:document.addEventListener,__HASNARIA_DATA_SYNC:coordinator};
 const source=buildCanonicalSalesRuntime(path.join(__dirname,'..')).replace('  var tries = 0;','  window.salesTest = { state: STATE, draw: draw };\n  var tries = 0;');
 vm.runInNewContext(source,{window,document,Date,Intl,Number,String,Array,Object,Promise,JSON,encodeURIComponent,atob:v=>Buffer.from(v,'base64').toString(),localStorage:{length:0,getItem:()=>null},MutationObserver:class{observe(){}},setTimeout(){},clearTimeout(){},fetch(url,options){assert.equal(options.method,undefined);assert.equal(options.body,undefined);return new Promise(resolve=>requests.push({url,options,resolve}));}});
 const state=window.salesTest.state;state.rows=metric(100);state.fetched=true;state.viewFrom='2026-10-01';state.viewTo='2026-10-31';state.viewMonth='2026-10';window.salesTest.draw();
 return {window,state,requests,events,host,month,get renders(){return renders;},get html(){return html;},set safe(v){safe=v;},set hidden(v){hidden=v;},set token(v){token=v;},refresh(){return handler('interval');},respond(r,data,fail=false){r.resolve({ok:!fail,status:fail?503:200,headers:{get:()=> 'application/json'},json:async()=>data,text:async()=>'temporarily unavailable'});}};
}
(async()=>{
 const x=setup(),initial=x.renders;const p=x.refresh();await tick();assert.equal(x.requests.length,1,'sync must use one aggregate query');assert.ok(x.requests[0].url.includes('daily_metrics?brand_id=eq.'+brand));x.respond(x.requests[0],metric(100));await p;assert.equal(x.renders,initial);assert.equal(x.state.hourlySales.length,0);
 const p2=x.refresh();await tick();assert.equal(x.requests.length,2);x.respond(x.requests[1],metric(250));await p2;assert.equal(x.state.rows[0].cash_revenue,250);assert.match(x.html,/250/);assert.equal(x.renders,initial+1);
 x.hidden=true;const n=x.requests.length;await x.refresh();assert.equal(x.requests.length,n);x.hidden=false;
 const failed=x.refresh();await tick();const old=x.state.rows;x.respond(x.requests.at(-1),null,true);await failed;assert.equal(x.state.rows,old);
 const y=setup(),pending=y.refresh();await tick();y.token=jwt('other-owner');y.respond(y.requests[0],metric(999));await pending;assert.equal(y.requests.length,1);assert.equal(y.state.rows[0].cash_revenue,100);
 assert.equal(typeof x.window.__hasnariaReloadSales,'function');assert.ok(initial>0);console.log('Owner Sales single-query sync, render stability, hidden-tab guard and session protection: PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
