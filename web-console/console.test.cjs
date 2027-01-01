const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const node=()=>({innerHTML:'',onclick:null,onsubmit:null,addEventListener(){},querySelector:node});
const c=vm.createContext({console,sessionStorage:{getItem:()=>null},location:{hash:''},document:{querySelector:node,hidden:false},window:{addEventListener(){}},setInterval(){},setTimeout(){},Date,URL,crypto:require('node:crypto').webcrypto});
vm.runInContext(fs.readFileSync(__dirname+'/console.js','utf8'),c);
let n=0;
for(const role of ['admin','merchant','agent','support','finance','ops']){
const fixture={me:{role,id:'u1',name:'测试'},merchants:[],agents:[],plans:[],orders:[],ledger:[],entitlements:[],commissions:[],users:[],threads:[],messages:[],collections:[],operations:[],audit:[],translation:{}};
c.fixture=fixture;vm.runInContext('data=fixture',c);
for(const route of vm.runInContext('navs[data.me.role].map(x=>x[0])',c)){c.route=route;const html=vm.runInContext('page=route;view()',c);assert.equal(typeof html,'string');assert.ok(html.length>30,role+'/'+route);assert.ok(!html.includes('undefined'),'undefined content: '+role+'/'+route);n++;}}
const escaped=vm.runInContext("esc('<img src=x onerror=alert(1)>')",c);assert.ok(!escaped.includes('<img'));assert.ok(escaped.includes('&lt;'));
console.log(n+' role/page render checks passed; user-content escaping passed; '+vm.runInContext('LANGS.length-1',c)+' target languages.');
