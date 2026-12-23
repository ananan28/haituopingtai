'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {workspace}=require('../plugins/line/workspace');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(translate){
  const service=workspace(translate);
  const data={peer:'123',title:'Test',rows:[{text:'Hello'},{text:'Thank you'},{text:'Hello'},{out:true,text:'你好'}],contacts:[]};
  const commands=[];
  const bridge={integrated:true,async workspace(msg){commands.push(msg);return structuredClone(data);}};
  const view=(opts={})=>service.handle(bridge,{op:'view',engine:'phrases',lang:'zh-CN',auto:true,...opts},()=>true);
  return {data,view,commands,service,bridge};
}
test('incoming translations prioritize the newest row, deduplicate, and clear on peer or language changes',async()=>{
  const calls=[];
  const f=fixture(async source=>{calls.push(source);return {ok:true,text:'translated '+source};});
  await f.view();await tick();
  const {rows}=await f.view();
  assert.deepEqual(calls,['Hello','Thank you']);
  assert.equal(rows[0].translation,rows[2].translation);
  assert.equal(rows[3].translation,undefined);
  f.data.peer='987';
  assert.ok(!(await f.view()).rows[0].translation);
  await tick();
  assert.equal(calls.length,4);
  assert.ok(!(await f.view({lang:'en'})).rows[0].translation);
  assert.ok(!(await f.view({auto:false})).rows[0].translation);
});
test('discard completion after shutdown and prohibit hosted translation',async()=>{
  const gate=Promise.withResolvers();
  const f=fixture(()=>gate.promise);
  await f.view();f.service.reset();gate.resolve({ok:true,text:'old'});await tick();
  const result=await f.view({engine:'platform'});
  assert.equal(result.unsupported,true);
  assert.ok(result.rows.every(row=>!row.translation));
  assert.equal((await f.view()).rows[0].translation,undefined);
});
test('hidden requests and invalid send targets never reach the client',async()=>{
  const f=fixture();
  const command={op:'send',text:'Test',peer:'123',title:'Test'};
  for(const opts of [{peer:''},{title:''},{text:' '},{text:'x'.repeat(4001)},{op:'other'}])
    assert.ok((await f.service.handle(f.bridge,{...command,...opts},()=>true)).error);
  assert.ok((await f.service.handle(f.bridge,command,()=>false)).error);
  assert.deepEqual(f.commands,[]);
});

test('reply preview stays local and an old recipient cannot receive a delayed result',async()=>{
  const work=Promise.withResolvers();
  const f=fixture(()=>work.promise);
  f.data.canSend=true;
  const preview={op:'preview',peer:'123',title:'Test',text:'你好',engine:'offline',lang:'en'};
  const call=opts=>f.service.handle(f.bridge,opts,()=>true);
  assert.equal((await call(preview)).error,'invalid');
  await f.view({auto:false});
  assert.equal((await call({...preview,engine:'platform'})).error,'invalid');
  const first=call(preview);
  f.data.peer='234';await f.view({auto:false});
  work.resolve({ok:true,text:'Hello'});
  assert.equal((await first).error,'changed');
  assert.equal((await call({...preview,peer:'234'})).text,'Hello');
  assert.ok(f.commands.every(c=>c.op==='view'));
});
