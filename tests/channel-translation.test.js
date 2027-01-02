'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {TranslationStore}=require('../src/translation-store');const {createChannelTranslation}=require('../src/channel-translation');
function fixture(translate){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'haituo-channel-translations-'));const store=new TranslationStore(path.join(dir,'cache.db'));
 let identity={scope:'server:a',accountIds:['port'],demo:false},revision=1;
 const access={current:()=>identity,revision:()=>revision,can:()=>true,authorize:async()=>({ok:true})};
 const request=createChannelTranslation({access,store,translate});
 return{store,request,binding:{scope:'server:a',accountId:'port',channel:'signal'},value:{chatId:'chat',lang:'en',sourceText:'Original message'},
  change(next){identity=next;revision++;},close(){store.close();fs.rmSync(dir,{recursive:true,force:true});}};
}
test('shared service supports Signal and Telegram with immediate durable local commits and isolated cache keys',async()=>{
 let calls=0;const f=fixture(async input=>{calls++;assert.equal(input.accountId,'port');assert.equal(input.scope,'server:a');return{text:'Answer '+calls,provider:'fixture'};});
 try{for(const channel of ['signal','telegram','telegram-k','telegram-a']){
 const binding={...f.binding,channel};const first=await f.request(binding,f.value);assert.equal(first.cacheHit,false);f.store.close();
 const second=await f.request(binding,f.value);assert.equal(second.cacheHit,true);assert.equal(second.text,first.text);
 }assert.equal(calls,4);}finally{f.close();}
});
test('forged scope and renderer identities are rejected before any provider call',async()=>{
 let calls=0;const f=fixture(async()=>{calls++;return{text:'private'};});try{
 for(const key of ['accountId','scope','platform','portId'])await assert.rejects(f.request(f.binding,{...f.value,[key]:'forged'}));
 await assert.rejects(f.request({...f.binding,scope:'server:other'},f.value));await assert.rejects(f.request({...f.binding,channel:'unknown'},f.value));
 await assert.rejects(f.request(f.binding,{...f.value,chatId:''}));assert.equal(calls,0);
 }finally{f.close();}
});
test('same-content requests deduplicate and late replies cannot persist across identity changes',async()=>{
 let release,calls=0;const f=fixture(()=>{calls++;return new Promise(resolve=>{release=resolve;});});try{
 const a=f.request(f.binding,f.value),b=f.request(f.binding,f.value);const failures=Promise.all([assert.rejects(a,/changed/),assert.rejects(b,/changed/)]);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1);f.change({scope:'server:b',accountIds:['port']});release({text:'Old identity private answer',provider:'fixture'});await failures;
 const count=f.store.database().prepare('SELECT COUNT(*) AS count FROM translation_cache').get().count;assert.equal(count,0);
 }finally{f.close();}
});
