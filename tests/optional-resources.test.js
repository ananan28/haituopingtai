'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');const {OptionalResources}=require('../signal/optional-resources');
const bytes=Buffer.from('official-resource-fixture');const decl={url:'https://updates2.signal.org/static/fixture',size:bytes.length,digest:createHash('sha512').update(bytes).digest('base64')};
test('verified official resources persist and concurrent requests deduplicate; corrupt cache is repaired',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'haituo-resources-'));let calls=0;
 const options={declarations:{'emoji-index-en.json':decl},directory:dir,fetchBuffer:async()=>{calls++;return bytes;}};
 try{const store=new OptionalResources(options);const a=store.get('emoji-index-en.json'),b=store.get('emoji-index-en.json');assert.equal(a,b);assert.deepEqual(await a,bytes);assert.equal(calls,1);
 const next=new OptionalResources(options);assert.deepEqual(await next.get('emoji-index-en.json'),bytes);assert.equal(calls,1);
 await fs.writeFile(path.join(dir,'emoji-index-en.json'),'corrupt');await next.get('emoji-index-en.json');assert.equal(calls,2);
 assert.equal(await next.get('unknown'),undefined);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('renderer cannot supply a path, URL, invalid declaration, or corrupted resource',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'haituo-resources-'));let calls=0;
 try{for(const name of ['../escape','https://evil.test/x']){
 const r=new OptionalResources({directory:dir,declarations:{[name]:decl},fetchBuffer:async()=>{calls++;return bytes;}});await assert.rejects(r.get(name));}
 for(const url of ['http://updates2.signal.org/x','https://updates2.signal.org.evil.test/x']){const r=new OptionalResources({directory:dir,declarations:{safe:{...decl,url}},fetchBuffer:async()=>{calls++;return bytes;}});await assert.rejects(r.get('safe'));}
 assert.equal(calls,0);
 const r=new OptionalResources({directory:dir,declarations:{safe:decl},fetchBuffer:async()=>Buffer.alloc(bytes.length)});await assert.rejects(r.get('safe'),/integrity/);await assert.rejects(fs.access(path.join(dir,'safe')));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
