'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {captions}=require('../plugins/line/captions');
test('only local engines, visible single caption, no retranslating unchanged text',async()=>{
  let reads=0,calls=0;
  const bridge={read:async()=>{reads++;return 'Hello';}};
  const c=captions(async source=>{calls++;return {ok:true,text:'你好'};});
  for(const engine of ['platform','local'])
    assert.ok((await c.poll(bridge,'zh-CN',engine,()=>true)).error);
  await c.poll(bridge,'zh-CN','offline',()=>false);
  assert.equal(reads,0);
  for(let i=0;i<3;i++)assert.deepEqual(await c.poll(bridge,'zh-CN','offline',()=>true),{source:'Hello',translation:'你好'});
  assert.equal(calls,1);
  c.reset();
  await c.poll(bridge,'zh-CN','offline',()=>true);
  assert.equal(calls,2);
});
test('discard changes during inference, hidden sessions and stopped reads',async()=>{
  for(const state of ['hide','stop','changed']){
    let visible=true,line='Hello';
    const bridge={read:async()=>line};
    const c=captions(async()=>{
      if(state==='hide')visible=false;
      if(state==='stop')c.reset();
      if(state==='changed')line='New message';
      return {ok:true,text:'你好'};
    });
    assert.deepEqual(await c.poll(bridge,'zh-CN','offline',()=>visible),{});
  }
});
test('empty and nonlinguistic lines dropped, otherwise use local translation',async()=>{
  const c=captions();
  for(const text of ['','12:29','123456','x'.repeat(2001)]){
    assert.deepEqual(await c.poll({read:async()=>text},'zh-CN','phrases',()=>true),{});
  }
  const result=await c.poll({read:async()=>'你好'},'en','phrases',()=>true);
  assert.equal(result.translation,'Hello');
});

test('failed translation backs off for the same line but the next message runs immediately',async()=>{
  let calls=0,line='first';
  const service=captions(async()=>{calls++;return {ok:false,error:'miss'};});
  const poll=()=>service.poll({read:async()=>line},'en','phrases',()=>true);
  assert.equal((await poll()).error,'miss');
  await poll();
  assert.equal(calls,1);
  line='next';await poll();assert.equal(calls,2);
});
