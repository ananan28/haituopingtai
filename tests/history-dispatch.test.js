'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {setImmediate:tick}=require('node:timers/promises');
const provider=(id,model='preferred')=>({id,model,key:'fixture-'+id,url:'https://fixture.invalid/chat'});
test('3000 out-of-order history jobs, deduplication, model weights and reserved interactive path',async()=>{
  const {plan,dispatcher}=await import('../supabase/functions/platform-translate/dispatch.mjs');
  const entries=plan({primary:[{...provider('bad','disabled'),enabled:false},{...provider('missing','wrong'),key:' '},
    provider('a'),provider('b','PREFERRED'),provider('c','other'),provider('d'),provider('e'),provider('a')],
    backup:[provider('f','other'),provider('g','different'),provider('h','third'),provider('i','fourth')]});
  const dispatch=dispatcher(entries),busy=new Map(),used=new Set(),done=[],first=[];
  let active=0,peak=0;
  const send=async(p,v)=>{
    if(v.purpose==='input')return {text:p.id};
    if(first.length<12)first.push(p.id);
    busy.set(p.id,(busy.get(p.id)||0)+1);
    assert.ok(busy.get(p.id)<=('abde'.includes(p.id)?2:1));used.add(p.id);
    peak=Math.max(peak,++active);
    for(let i=0;i<=v.n%3;i++)await tick();
    busy.set(p.id,busy.get(p.id)-1);active--;done.push(v.n);
    return {text:JSON.stringify(v)};
  };
  let next=0;
  const workers=Array.from({length:24},async()=>{
    while(next<3000){
      const n=next++,v={purpose:'history',account:n%5,conversation:n%7,message:n%37,text:'原文'+n,language:n%2?'zh-CN':'en',n};
      assert.deepEqual(JSON.parse((await dispatch(v,send)).text),v);
    }
  });
  assert.equal((await dispatch({purpose:'input'},send)).text,'a');
  assert.equal(active,12);
  await Promise.all(workers);
  assert.equal(peak,12);assert.equal(used.size,9);assert.equal(entries.length,9);
  assert.deepEqual(first.slice(0,4),['a','b','d','e']);assert.equal(new Set(first.slice(0,9)).size,9);
  assert.ok(done.some((v,i)=>v!==i));
});
test('rate limited and truncated results reroute, manual retry rotates enabled primary',async()=>{
  const {createProviderChain}=await import('../supabase/functions/platform-translate/core.mjs');
  const seen=[];
  const chain=createProviderChain({primary:[provider('first'),provider('second','two')],backup:[provider('backup','third')]},async(_,req)=>{
    const id=req.headers.authorization.slice(15);seen.push(id);
    if(id==='first')return new Response('',{status:429,headers:{'retry-after':'30'}});
    const prompt=JSON.parse(req.body).messages[0].content;
    assert.match(prompt,/without abbreviations/);
    return Response.json({choices:[{finish_reason:id==='second'&&seen.length===2?'length':'stop',message:{content:'ok'}}]});
  });
  const job={purpose:'history',text:'abc',language:'en'};
  assert.equal((await chain(job)).provider,'backup');
  assert.equal((await chain({...job,purpose:'manual',rotation:1})).provider,'second');
  assert.equal((await chain(job)).provider,'second');
  assert.deepEqual(seen,['first','second','backup','second','second']);
});
test('swapped response cannot be attached to a different message',async()=>{
  const {createTranslator}=require('../platform-translation');
  const access={current:()=>({scope:'s',accountIds:['a']}),revision:()=>1,can:()=>true};
  const run=createTranslator({access,getClient:()=>({functions:{invoke:async(_,args)=>({
    data:{ok:true,text:'wrong',provider:'test',requestId:args.body.requestId,binding:'stale'}
  })}})});
  await assert.rejects(run({scope:'s',accountId:'a',conversationId:'c',messageId:'m',question:'q',language:'en'}));
});
