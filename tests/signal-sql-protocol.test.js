'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events'),v8=require('node:v8');
const {ProfileSqlClient}=require('../signal/sql-client');
test('official SQL worker uses raw argument arrays while legacy serialized callers retain their result format',async()=>{
 const requests=[];const worker=new EventEmitter();worker.terminate=async()=>{};
 worker.postMessage=message=>{requests.push(message.request);queueMicrotask(()=>worker.emit('message',{seq:message.seq,response:message.request.type==='init'?undefined:{result:{id:'result'}}}));};
 const client=new ProfileSqlClient({protocol:'official',workerFactory:()=>worker});
 try{await client.initialize({configDir:'/fixture',key:'fixture'});
 const raw=await client.sqlRead('getItemById','key');assert.deepEqual(raw,{id:'result'});assert.deepEqual(requests.at(-1).args,['key']);assert.equal(requests.at(-1).data,undefined);
 const serialized=await client.sqlReadSerialized('getItemById',v8.serialize(['other']));assert.deepEqual(v8.deserialize(serialized),{id:'result'});assert.deepEqual(requests.at(-1).args,['other']);
 }finally{await client.close();}
});
