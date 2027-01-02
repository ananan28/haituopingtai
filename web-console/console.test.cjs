const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const node=()=>({innerHTML:'',onclick:null,onsubmit:null,addEventListener(){},querySelector:node});
const c=vm.createContext({console,sessionStorage:{getItem:()=>null},location:{hash:'',href:'http://127.0.0.1:4173/console.html',origin:'http://127.0.0.1:4173'},document:{querySelector:node,hidden:false},window:{addEventListener(){}},setInterval(){},setTimeout(){},Date,URL,crypto:require('node:crypto').webcrypto});
for(const file of ['design.js','routing.js','notifications.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),c);
vm.runInContext(fs.readFileSync(__dirname+'/console.js','utf8'),c);vm.runInContext(fs.readFileSync(__dirname+'/console-extensions.js','utf8'),c);vm.runInContext(fs.readFileSync(__dirname+'/console-operations.js','utf8'),c);
let n=0;
for(const role of ['admin','merchant','agent','support','finance','ops','staff']){
const fixture={me:{role,id:'u1',name:'测试'},merchants:[],agents:[],plans:[],orders:[],ledger:[],entitlements:[],commissions:[],users:[],threads:[],messages:[],collections:[],operations:[],audit:[],translation:{}};
c.fixture=fixture;vm.runInContext('data=fixture',c);
for(const route of vm.runInContext('navs[data.me.role].map(x=>x[0])',c)){c.route=route;const html=vm.runInContext('page=route;view()',c);assert.equal(typeof html,'string');assert.ok(html.length>30,role+'/'+route);assert.ok(!html.includes('undefined'),'undefined content: '+role+'/'+route);n++;}}
const escaped=vm.runInContext("esc('<img src=x onerror=alert(1)>')",c);assert.ok(!escaped.includes('<img'));assert.ok(escaped.includes('&lt;'));
console.log(n+' role/page render checks passed; user-content escaping passed; '+vm.runInContext('LANGS.length-1',c)+' target languages.');
for (const role of ['admin','merchant','agent','support','finance','ops','staff']) {
 c.role=role;
 const [menu,html]=vm.runInContext('data.me.role=role;[navs[role],sidebar(navs[role],"overview",2)]',c)
 for(const [route] of menu)assert.ok(html.includes('data-page="'+route+'"'),role+'/'+route);
 assert.equal(html.includes('data-page="translation"'),role==='admin');assert.equal(html.includes('data-page="notifications"'),role==='admin');
}
assert.ok(vm.runInContext('routingPanel()',c).includes('添加第一个翻译模型'));
vm.runInContext("routeUI.tab='policy'",c);
assert.ok(vm.runInContext('routingPanel()',c).includes('分流与故障切换'));
c.rows=Array.from({length:100},(_,i)=>({name:'API '+i,provider:'openai',model:'m'+Math.floor(i/20),id:'r'+i,enabled:i!==0,configured:i%2,credential_slot:i%20+1}));
const rows=(q,filter)=>{c.q=q;c.filter=filter;return vm.runInContext('poolRows(rows,q,filter)',c)};
assert.equal(rows('','all').match(/data-group=/g).length,5);
assert.equal(rows('','all').match(/data-pool-edit=/g).length,100);
assert.equal(rows('','missing').match(/data-pool-edit=/g).length,49);
assert.equal(rows('API 99','on').match(/data-pool-edit=/g).length,1);
assert.ok(rows('API 99','off').includes('没有符合条件'));
c.rows[0].name='<img onerror=attack()>';
assert.ok(!rows('','off').includes('<img'));
console.log('Navigation by role, empty and policy views, 100 sample API rows across 5 groups, filtering and escaping passed.');
const sample=vm.createContext({console,document:{documentElement:{hasAttribute:()=>true},addEventListener(){},querySelector:node},window:{addEventListener(){}},location:{href:'https://example.org/preview.html',hash:''},setInterval(){},setTimeout(){},URL,Date});
for(const f of ['design','routing','notifications','console','console-extensions','console-operations'])vm.runInContext(fs.readFileSync(__dirname+'/'+f+'.js','utf8'),sample)
vm.runInContext('function setupTemplates(){};render=()=>{};',sample);
vm.runInContext(fs.readFileSync(__dirname+'/sample.js','utf8'),sample);
assert.deepEqual(Array.from(vm.runInContext('groupAPIs(cx().models).map(g=>g.length)',sample)),[6,5,4,5,4]);
assert.equal(vm.runInContext('session',sample),null);
assert.ok(vm.runInContext('overviewPage()',sample).includes('查看路由监控'));
const monitor=fs.readFileSync(__dirname+'/monitor.js','utf8')
assert.ok(!/\bfetch\(|XMLHttpRequest|localStorage|sessionStorage|postMessage/.test(monitor));
assert.ok(!fs.readFileSync(__dirname+'/console.html','utf8').includes('sample.js'));
console.log('Read-only preview, five model families, 24 sample APIs and simulation isolation passed.');
