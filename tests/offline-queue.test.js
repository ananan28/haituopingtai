'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createQueue}=require('../src/offline-chat');
test('interactive translations overtake history, with a bounded burst and no stale work',async()=>{
  const seen=[],gate=Promise.withResolvers();
  const queue=createQueue(async text=>{
    seen.push(text);
    if(text==='first')await gate.promise;
    if(text==='bad')throw Error();
    return text;
  });
  let valid=true;
  const batch=[queue.enqueue('first','en',{background:true}),queue.enqueue('old','en',{current:()=>valid}),
    queue.enqueue('history','en',{background:true}),...['a','bad','b','c'].map(x=>queue.enqueue(x,'en'))];
  valid=false;
  gate.resolve();
  assert.deepEqual(await Promise.all(batch),['first',null,'history','a',null,'b','c']);
  assert.deepEqual(seen,['first','a','bad','b','history','c']);
});
test('history cannot fill reserved slots and close cancels pending work',async()=>{
  const gate=Promise.withResolvers();
  const queue=createQueue(()=>gate.promise);
  const history=()=>queue.enqueue('h','en',{background:true});
  const jobs=Array.from({length:13},history);
  assert.equal(await history(),null);
  for(let i=0;i<4;i++)jobs.push(queue.enqueue('live','en'));
  assert.equal(await queue.enqueue('full','en'),null);
  queue.close();
  gate.resolve('obsolete');
  assert.deepEqual(await Promise.all(jobs),Array(17).fill(null));
  assert.equal(await history(),null);
});
