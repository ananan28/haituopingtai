const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {install,permitted}=require('../src/triple-space');
test('three spaces translate once, do not send, reject stale draft and wrong origin',async()=>{
 const wc=new EventEmitter(),written=[];let calls=0,enabled=true,valid=true;
 Object.assign(wc,{getURL:()=>'https://web.whatsapp.com/',isDestroyed:()=>false,isFocused:()=>true,
 executeJavaScriptInIsolatedWorld:async(_,scripts)=>scripts[0].code.endsWith('"read")')?'hello':valid,insertText:text=>written.push(text)});
 const entry={visible:true,channel:'whatsapp',scope:'a',cleanups:[],view:{webContents:wc}};
 install(entry,{can:()=>true,current:()=>({scope:'a'}),revision:()=>4},async()=>{calls++;return{text:'你好'}},()=>enabled);
 const press=async()=>{for(let i=0;i<3;i++)wc.emit('before-input-event',{preventDefault(){}},{code:'Space',type:'keyDown'});await new Promise(setImmediate)};
 await press();valid=false;await press();enabled=false;await press();
 assert.equal(calls,2);assert.deepEqual(written,['你好']);entry.cleanups[0]();assert.equal(wc.listenerCount('before-input-event'),0);
 assert.equal(permitted('teams','https://login.microsoftonline.com'),false);
 assert.equal(permitted('whatsapp','https://web.whatsapp.com.example.org'),false);
});
