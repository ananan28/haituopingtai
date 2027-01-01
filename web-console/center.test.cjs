// Run with linkedom installed as a development dependency.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require('linkedom');
const live=process.argv.includes('--live');
const markup=fs.readFileSync(__dirname+(live?'/console.html':'/admin.html'),'utf8');
const {document,window}=parseHTML(markup);
window.HTMLElement.prototype.scrollIntoView=()=>{};
const c=vm.createContext({document,FormData:class{constructor(form){this.form=form}getAll(k){return [...this.form.querySelectorAll("input:checked")].filter(el=>el.name===k).map(el=>el.value)}},sessionStorage:{getItem:()=>null},window:{addEventListener(){}},URL,Date,console,location:{hash:'',href:'http://localhost/admin.html'},setInterval(){},setTimeout(){},crypto:require('node:crypto').webcrypto});
const run=x=>vm.runInContext(x,c);
for(const [,file] of markup.matchAll(/script src="([^"]+)"/g))if(file!=='start.js')run(fs.readFileSync(__dirname+'/'+file,'utf8'));
(async()=>{
 if(live){c.input=JSON.parse(fs.readFileSync(0,'utf8'));run('data=input;api=async()=>data.inbox');}
 const routes=run('navs.admin.map(v=>v[0])');
 for(const k of routes){
  run('jump('+JSON.stringify(k)+')');
  assert.equal(document.querySelector('.active').dataset.page,k);
  assert(!/undefined|NaN/.test(document.querySelector('main').textContent),k)
 }
 if(live)return console.log("PASS",routes.length,"authenticated routes");
 run("jump('monitor')");
 for(const t of ['topology','tree','load','matrix','flow']){
  run("monitorTab='"+t+"';render()");
  if(t!=='flow')assert.equal(document.querySelectorAll('[data-line]').length,24)
 }
 await run("api('api_toggle',{id:'sample0-0',enabled:false})");
 assert.notEqual(run("window.sendTrial('run','sample0-0')"),'sample0-0');
 await run("api('pool_toggle',{id:'sample0-0',enabled:false})");
 assert(!run("window.sendTrial('run','sample0-0')").startsWith('sample0-'));
 await run("api('pool_toggle',{id:'sample0-0',enabled:true})");
 assert(!run("window.sendTrial('pool','sample0-0')").startsWith('sample0-'));
 run("window.sendTrial('clear');data.translation.fallbackEnabled=false");
 assert.equal(run("window.sendTrial('pool','sample0-0')"),undefined);
 assert.equal(run("total(data.usage.merchants,'today_used')"),run("data.metrics.days.at(-1).chars"));
 const old=run("data.merchants[0].characters");
 await run("api('admin_order',{merchant_id:'demo0',product_id:'plan2',request_key:'k'})");
 for(let n=0;n<2;n++)await run("api('order_credit_test',{id:data.orders[0].id})");
 assert.equal(run('data.merchants[0].characters'),old+1000000);
 await run("api('merchant_save',{name:'<script>throw Error()</script>'})");
 run("jump('customers')");assert(!document.querySelector('main script'));
 run("data.metrics.lines=[];data.metrics.days.forEach(x=>x.revenue=x.cost=x.chars=0);data.client.models=[];jump('overview')");
 assert(!document.querySelector('main').innerHTML.includes('NaN'));
 console.log('PASS',routes.length,'admin pages, five charts, 24 endpoints, single and pool disable, failover on/off, idempotent credit, escaping, empty metrics');
})().catch(e=>{console.error(e);process.exitCode=1})
