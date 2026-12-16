'use strict';
// Only the disposable Supabase CLI stack. No hosted calls or real users.
const assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {createTranslator}=require('../platform-translation');
const {account}=require('../src/commercial-account');
const url=process.env.SUPABASE_URL;
assert.equal(url,'http://127.0.0.1:54321');
assert.ok(process.env.SUPABASE_ANON_KEY);
const auth=require('../auth');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ht-stack-'));
const file=path.join(dir,'session.json');
const storage={isEncryptionAvailable:()=>true,encryptString:value=>Buffer.from(value),decryptString:value=>value.toString()};
async function run(){
  assert.equal(auth.init(file,storage).configured,true);
  const email=randomUUID()+'@example.com',first=randomUUID()+'AZ8!',second=randomUUID()+'AZ8!';
  const registered=await auth.signUp(email,first);
  assert.ok(registered.ok,'Local signup failed: '+registered.error);
  assert.equal(registered.needsEmailConfirm,false);
  await auth.signOut();
  const logged=await auth.signIn(email,first);
  assert.ok(logged.ok,logged.error);
  const user={...logged.user,scope:'server:'+logged.user.id};
  assert.equal(user.role,'user');
  const client=auth.getClient();
  const own=account(client,user,()=>true);
  const before=await own.balance();
  assert.equal(before.remaining,100000);
  assert.deepEqual(before.entries,[]);
  const changed=await own.changePassword(first,second);
  assert.ok(changed.ok,changed.error);
  assert.ok((await auth.signOut()).ok);
  const again=await auth.signIn(email,second);
  assert.equal(again.user?.id,user.id,again.error);
  console.log('PASS signup, login, profile, wallet, password change and login again');
  async function add(channel){
    const {error,data}=await client.rpc('create_channel_port',{p_channel:channel,p_name:'fixture-'+channel});
    assert.ifError(error);
    return data.id;
  }
  const ports=[];
  for(const channel of ['whatsapp','signal','telegram-a'])ports.push(await add(channel));
  const restored=await auth.getSession();
  assert.deepEqual(restored.user?.accountIds.slice().sort(),ports.slice().sort());
  Object.assign(user,restored.user);
  const access={current:()=>user,can:()=>true,revision:()=>1};
  const translate=createTranslator({access,getClient:()=>client});
  const job=(port,text='Hello')=>({accountId:port,scope:user.scope,purpose:'history',question:text,
    language:'zh-CN',conversationId:'fixture',messageId:'message-1'});
  // Only retry startup readiness using the identical idempotency key.
  for(let attempt=0;;attempt++){
    try{assert.equal((await translate(job(ports[0]))).text,'你好');break;}
    catch(e){if(attempt>=4)throw e;await wait(2000);}
  }
  await Promise.all(ports.map(p=>translate(job(p))));
  const after=await own.balance();
  assert.equal(after.remaining,before.remaining-15);
  assert.equal(after.entries.length,3);
  assert.deepEqual(after.entries.map(e=>e.chars),[5,5,5]);
  console.log('PASS three channel ports, authenticated Edge Function, scoped ledger and idempotent replay');
  await assert.rejects(translate(job(ports[0],'Unavailable')));
  const refunded=await own.balance();
  assert.equal(refunded.remaining,after.remaining);
  assert.equal(refunded.entries.length,3);
  console.log('PASS provider failure refunded, no extra ledger row');
  await auth.signOut();
}
run().then(()=>process.exit(0),error=>{console.error(error.message,error.stack?.split('\n').filter(l=>l.includes('supabase-stack.cjs')).slice(-2));process.exit(1);});
