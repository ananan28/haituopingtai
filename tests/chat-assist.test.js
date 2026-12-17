'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createAssist}=require('../src/chat-assist');
const {localTranslate}=require('../src/chat-language');
function fixture({local=false,invoke,translate,engine}={}){
  let visible=true,revision=1,url='https://example.invalid/chat';
  const identity={scope:'test',local,accountIds:['a']};
  const inserted=[];
  const wc={isDestroyed:()=>false,getURL:()=>url,focus(){},insertText:async value=>inserted.push(value)};
  const entry={channel:'p',view:{getVisible:()=>visible,webContents:wc}};
  const manager={currentView:id=>id==='a'?entry:null};
  const access={current:()=>identity,can:()=>true,authorize:async()=>({ok:true}),revision:()=>revision};
  const registry={active:[{id:'p',composer:'#editor',inbound:'.received'}],groups:new Map([['p','p']])};
  return {assist:createAssist({access,manager,registry,invoke,translate,local:engine}),inserted,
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

test('in-flight automatic translation follows mode changes and is discarded after clearing or switching',async()=>{
  for(const change of ['mode','clear','navigate','hide']){
    const calls=[];
    const work=Promise.withResolvers(),started=Promise.withResolvers();
    const f=fixture({local:true,engine:async()=>{started.resolve();return work.promise;},
      invoke:async(_wc,msg)=>{calls.push(msg);return {ok:true,text:'Hello'};}});
    const pending=f.assist('a',{op:'scan',lang:'zh-CN',engine:'offline',mode:'both'});
    await started.promise;
    if(['navigate','hide'].includes(change))f[change]();
    else await f.assist('a',{op:change,mode:'translation'});
    work.resolve({ok:true,text:'你好'});
    assert.equal((await pending).ok,change==='mode');
    const shown=calls.find(msg=>msg.op==='show');
    if(change==='mode')assert.equal(shown.mode,'translation');
    else assert.equal(shown,undefined);
  }
});
test('failed auto translation schedules a retry and leaves the source visible',async()=>{
  const calls=[];
  const f=fixture({local:true,engine:async()=>({ok:false,error:'offline'}),
    invoke:async(_wc,msg)=>{calls.push(msg);return {ok:true,text:'Hello'};}});
  const result=await f.assist('a',{op:'scan',lang:'zh-CN',engine:'offline',mode:'translation'});
  assert.equal(result.error,'offline');
  assert.deepEqual(calls.map(msg=>msg.op),['scan','retry']);
  assert.equal(calls[0].token,calls[1].token);
  assert.ok(calls[1].delay>=1000);
});

test('paid history requires opt-in, stable ids, unchanged conversation and correct port',async()=>{
  let calls=0,shows=0,chat='first',messageId=null;
  const f=fixture({invoke:async(_,v)=>{
    if(v.op==='scan')return {ok:true,text:'Hi',messageId,conversation:'peer'};
    if(v.op==='context')return {id:chat};
    if(v.op==='show')shows++;
    return {ok:true};
  },translate:async v=>{
    calls++;assert.equal(v.accountId,'a');assert.equal(v.purpose,'history');
    assert.equal(v.question,'Hi');assert.match(v.conversationId,/^[a-f0-9]{64}$/);
    if(calls===2)chat='other';
    return {text:'你好'};
  }});
  const scan=incoming=>f.assist('a',{op:'scan',engine:'platform',lang:'zh-CN',incoming});
  assert.equal((await scan(true)).ok,false);
  messageId='msg1';assert.equal((await scan(false)).ok,false);assert.equal(calls,0);
  assert.ok((await scan(true)).ok);
  assert.equal((await scan(true)).ok,false);assert.equal(shows,1);assert.equal(calls,2);
});

test('offline message reuse is scoped, bounded, resettable and never caches failures',async()=>{
  let chat='A',text='Hello',calls=0;
  const f=fixture({local:true,engine:async()=>{calls++;return text==='bad'?{ok:false}:{ok:true,text:'译文'};},
    invoke:async(_,v)=>v.op==='scan'?{ok:true,conversation:chat,text}:{ok:true}});
  const scan=(lang='zh-CN')=>f.assist('a',{op:'scan',lang,engine:'offline',mode:'both'});
  await scan();await scan();assert.equal(calls,1);
  chat='B';await scan();assert.equal(calls,2);
  await scan('en');assert.equal(calls,3);
  f.navigate();await scan('en');assert.equal(calls,4);
  f.change();await scan('en');assert.equal(calls,5);
  await f.assist('a',{op:'clear'});await scan('en');assert.equal(calls,6);
  text='bad';await scan();await scan();assert.equal(calls,8);
  for(let i=0;i<49;i++){text='line'+i;await scan();}
  text='line0';await scan();assert.equal(calls,58);
});

test('paste is local only and isolated from the reply draft, stale work and navigation',async()=>{
  const work=Promise.withResolvers();
  const paste={op:'paste',text:'first',lang:'en',engine:'offline'};
  const f=fixture({local:true,engine:text=>text==='first'?work.promise:{ok:true,text}});
  const first=f.assist('a',paste);
  assert.equal((await f.assist('a',{...paste,text:'second'})).text,'second');
  work.resolve({ok:true,text:'old'});
  assert.equal((await first).ok,false);
  assert.equal((await f.assist('a',{...paste,text:'x'.repeat(4001)})).ok,false);
  assert.equal((await f.assist('a',{...paste,engine:'platform'})).ok,false);
  assert.equal((await fixture().assist('a',paste)).ok,false);
  const pending=f.assist('a',paste);
  f.navigate();
  assert.equal((await pending).ok,false);
  assert.deepEqual(f.inserted,[]);
});

test('reverse check cannot translate arbitrary inputs or survive replacement of the draft',async()=>{
  const work=Promise.withResolvers();
  let calls=0;
  const f=fixture({local:true,invoke:async()=>({ok:true}),engine:async text=>{
    calls++;
    return text==='Hello'?work.promise:{ok:true,text:text==='你好'?'Hello':'Bye'};
  }});
  const check={op:'verify',engine:'phrases',lang:'zh-CN',text:'Hello'};
  assert.equal((await f.assist('a',check)).ok,false);
  assert.equal((await f.assist('a',request)).text,'Hello');
  assert.equal((await f.assist('a',{...check,text:'unrelated'})).ok,false);
  assert.equal(calls,1);
  const pending=f.assist('a',check);
  await Promise.resolve();
  assert.equal(calls,2);
  assert.equal((await f.assist('a',{...request,text:'再见'})).text,'Bye');
  work.resolve({ok:true,text:'你好'});
  assert.equal((await pending).ok,false);
  assert.deepEqual(f.inserted,[]);
});
