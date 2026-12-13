'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createAssist}=require('../src/chat-assist');
const {localTranslate}=require('../src/chat-language');
function fixture({local=false,invoke,translate}={}){
  let visible=true,revision=1,url='https://example.invalid/chat';
  const identity={scope:'test',local,accountIds:['a']};
  const inserted=[];
  const wc={isDestroyed:()=>false,getURL:()=>url,focus(){},insertText:async value=>inserted.push(value)};
  const entry={channel:'p',view:{getVisible:()=>visible,webContents:wc}};
  const manager={currentView:id=>id==='a'?entry:null};
  const access={current:()=>identity,can:()=>true,authorize:async()=>({ok:true}),revision:()=>revision};
  const registry={active:[{id:'p',composer:'#editor',inbound:'.received'}],groups:new Map([['p','p']])};
  return {assist:createAssist({access,manager,registry,invoke,translate}),inserted,
    hide(){visible=false;},change(){revision++;},navigate(){url+='/new';}};
}
const request={op:'translate',direction:'out',text:'你好',lang:'en',engine:'phrases'};
test('offline phrases work both ways, without guessing unmatched text',async()=>{
  assert.equal((await localTranslate('Hello!','zh-CN','phrases')).text,'你好');
  assert.equal((await localTranslate('你好，今天有时间吗？','en','phrases')).text,'Hello, do you have time today?');
  assert.equal((await localTranslate('send $123','zh-CN','phrases')).ok,false);
});
test('loopback translator uses fixed address and no redirects or remote fallback',async()=>{
  const output=await localTranslate('hello','zh-CN','local',async(url,opts)=>{
    assert.equal(url,'http://127.0.0.1:5000/translate');assert.equal(opts.redirect,'error');
    assert.equal(JSON.parse(opts.body).target,'zh');
    return {ok:true,json:async()=>({translatedText:'你好'})};
  });
  assert.equal(output.text,'你好');
  assert.equal((await localTranslate('hi','en','local',async()=>{throw Error('offline');})).ok,false);
});
test('local scope never calls paid translator and insert is explicit, single-use and scoped',async()=>{
  let calls=0;
  const f=fixture({local:true,invoke:async()=>({ok:true}),translate:()=>{calls++;}});
  assert.equal((await f.assist('fake',request)).ok,false);
  const reply=await f.assist('a',request);
  assert.equal(reply.text,'Hello');assert.equal(calls,0);assert.deepEqual(f.inserted,[]);
  assert.equal((await f.assist('a',{op:'insert',text:'other'})).ok,false);
  const apply=()=>f.assist('a',{op:'insert',text:reply.text});
  assert.equal((await apply()).ok,true);assert.equal((await apply()).ok,false);
  assert.deepEqual(f.inserted,['Hello']);
  await f.assist('a',request);f.navigate();assert.equal((await apply()).ok,false);
  f.hide();assert.equal((await f.assist('a',request)).ok,false);
});
test('platform request checks account and discards delayed results on account, page or visibility change',async()=>{
  for(const action of ['hide','change','navigate']){
    const f=fixture({translate:async value=>{
      assert.equal(value.accountId,'a');assert.equal(value.scope,'test');f[action]();return {text:'hello'};
    }});
    assert.equal((await f.assist('a',request)).ok,false);
    assert.equal((await f.assist('a',{op:'scan',engine:'local',lang:'en'})).ok,false);
  }
});
