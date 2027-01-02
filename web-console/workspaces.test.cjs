// Run with linkedom installed as a development dependency.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require('linkedom');
const live=process.argv.includes('--live');
const markup=fs.readFileSync(__dirname+(live?'/console.html':'/work.html'),'utf8');
const {document,window}=parseHTML(markup);
window.HTMLElement.prototype.scrollIntoView=()=>{};
const c=vm.createContext({document,history:{replaceState(){}},FormData:class{constructor(form){this.form=form}getAll(k){return [...this.form.querySelectorAll("input:checked")].filter(el=>el.name===k).map(el=>el.value)}},sessionStorage:{getItem:()=>null},window:{addEventListener(){}},URL,Date,console,location:{hash:'',href:'http://localhost/work.html'},setInterval(){},setTimeout(){},crypto:require('node:crypto').webcrypto});
const run=x=>vm.runInContext(x,c);
for(const [,file] of markup.matchAll(/script src="([^"]+)"/g))if(file!=='start.js')run(fs.readFileSync(__dirname+'/'+file,'utf8'));
(async()=>{
let n=0;
if(live){c.input=JSON.parse(fs.readFileSync(0,'utf8'));run("data=input;api=async()=>data.inbox")}
for(const role of live?[c.input.me.role]:Object.keys(run("roleMenus"))){
 if(!live)run("window.switchDemo('"+role+"')");
 for(const k of run('navs[data.me.role].map(x=>x[0])')){
  run("jump('"+k+"')");
  assert.equal(document.querySelector('.active').dataset.page,k);
  const main=document.querySelector('main');
  assert(main.querySelector('button, a'),role+'/'+k);
  assert(!/undefined|NaN|Invalid Date/.test(main.textContent),role+'/'+k);
  if(!live)assert(!document.querySelector('[type=password]'));
  n++
 }
}
if(live)return console.log(c.input.me.role,'PASS',n);
const change=r=>run('window.switchDemo("'+r+'")'),act=(a,v={})=>{c.value=v;return run("api('"+a+"',value)")};
change('merchant');
const previous=run('data.merchants[0].characters');
const o=await act('order_create',{request_key:'demo',product_id:'plan2',method:'BTC'});
const t=await act('thread_create',{subject:'test',body:'<img src=x>'});
change('finance');await act('order_credit_test',{id:o.id});await act('order_credit_test',{id:o.id});
assert.equal(run('data.messages.length'),0);
change('support');await act('thread_update',{id:t.id,status:'active'});await act('message_send',{thread_id:t.id,body:'received'});
change('merchant');assert.equal(run('data.merchants[0].characters'),previous+1000000);assert.equal(run('data.messages.at(-1).body'),'received');
change('agent');await act('commission_request');const id=run('data.invitation.requests[0].id');change('finance');await act('commission_review',{id,status:'approved'});await act('commission_review',{id,status:'test_settled',reference:'demo'});
change('agent');assert.equal(run('data.invitation.requests[0].status'),'test_settled');
change('ops');const op=await act('operation_save',{title:'demo',status:'planned'});await act('operation_update',{id:op.id,status:'active'});assert.equal(run('data.operations[0].status'),'active');
console.log(n,'demo pages PASS · merchant, finance, support, agent, ops');
})().catch(e=>{console.error(e);process.exitCode=1})
