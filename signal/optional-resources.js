'use strict';
// Public resources only, declared by the verified official core; no renderer URLs.
const fs=require('node:fs/promises'),path=require('node:path'),https=require('node:https');
const {createHash,randomBytes}=require('node:crypto');
function remote(url,size,certificateAuthority){
 return new Promise((resolve,reject)=>{
  const request=https.get(url,certificateAuthority?{ca:certificateAuthority}:{},response=>{
   if(response.statusCode!==200){response.resume();reject(new Error('Optional resource download failed'));return;}
   const chunks=[];let received=0;
   response.on('data',chunk=>{received+=chunk.length;if(received>size)response.destroy(new Error('Optional resource exceeds declaration'));else chunks.push(chunk);});
   response.on('error',reject);response.on('end',()=>resolve(Buffer.concat(chunks)));
  });request.setTimeout(30000,()=>request.destroy(new Error('Optional resource timeout')));request.on('error',reject);
 });
}
class OptionalResources {
 constructor({declarations,directory,fetchBuffer,certificateAuthority}){this.declarations=declarations;this.directory=directory;this.fetchBuffer=fetchBuffer || ((url,size)=>remote(url,size,certificateAuthority));this.pending=new Map();}
 get(name){
  if(typeof name!=='string'||!Object.hasOwn(this.declarations,name))return Promise.resolve(undefined);
  if(!/^[a-zA-Z0-9_.-]{1,160}$/.test(name)||name.includes('..'))return Promise.reject(new Error('Invalid resource name'));
  if(this.pending.has(name))return this.pending.get(name);
  const promise=this.load(name);this.pending.set(name,promise);
  promise.finally(()=>{if(this.pending.get(name)===promise)this.pending.delete(name);}).catch(()=>{});return promise;
 }
 async load(name){
  const decl=this.declarations[name],url=new URL(decl.url);
  if(url.protocol!=='https:'||!(url.hostname==='signal.org'||url.hostname.endsWith('.signal.org'))||url.username||url.password||!Number.isSafeInteger(decl.size)||decl.size<1||decl.size>50*1024*1024||Buffer.from(decl.digest,'base64').length!==64)throw new Error('Invalid official resource declaration');
  const valid=bytes=>Buffer.isBuffer(bytes)&&bytes.length===decl.size&&createHash('sha512').update(bytes).digest('base64')===decl.digest;
  const file=path.join(this.directory,name);
  try{const bytes=await fs.readFile(file);if(valid(bytes))return bytes;}catch(error){if(error.code!=='ENOENT')throw error;}
  const bytes=await this.fetchBuffer(url.href,decl.size);if(!valid(bytes))throw new Error('Optional resource integrity mismatch');
  await fs.mkdir(this.directory,{recursive:true,mode:0o700});const temporary=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  try{await fs.writeFile(temporary,bytes,{mode:0o600,flag:'wx'});await fs.rename(temporary,file);}finally{await fs.rm(temporary,{force:true});}
  return bytes;
 }
}
module.exports={OptionalResources};
