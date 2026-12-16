'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {account}=require('../src/commercial-account');
const id='00000000-0000-0000-0000-000000000001',user={id,scope:'server:'+id,role:'user',accounts:[{id:'port',name:'渠道 1'}]};
function fixture(role='user',change=()=>{}){
  const calls=[];
  const fetch=async(url,init)=>{
    const u=new URL(url);calls.push(u);
    assert.equal(init.method,'GET');
    if(u.pathname.endsWith('/usage_records')){
      assert.equal(u.searchParams.get('user_id'),'eq.'+id);
      assert.equal(u.searchParams.get('kind'),'eq.translate');
      assert.equal(u.searchParams.get('limit'),'20');
      change();
      return Response.json([{created_at:'2026-12-16T02:00:00Z',account_id:'port',chars:3,target_lang:'en'}]);
    }
    if(role==='staff'){
      assert.ok(u.pathname.endsWith('/staff_accounts'));assert.equal(u.searchParams.get('id'),'eq.'+id);
      return Response.json({char_quota:20,char_used:5,status:'active'});
    }
    assert.ok(u.pathname.endsWith('/wallets'));assert.equal(u.searchParams.get('user_id'),'eq.'+id);
    return Response.json({free_chars:15,paid_chars:20});
  };
  const client=createClient('https://fixture.invalid','fixture-public',{global:{fetch},auth:{persistSession:false,autoRefreshToken:false}});
  return {client,calls};
}
test('real SDK reads only own wallet and 20 recent settled translations, even for owner',async()=>{
  const {client,calls}=fixture();
  const data=await account(client,{...user,role:'owner'},()=>true).balance();
  assert.equal(data.remaining,35);assert.equal(data.entries[0].port,'渠道 1');assert.equal(calls.length,2);
});
test('staff sees assigned balance, never reads personal wallet',async()=>{
  const {client}=fixture('staff');
  const data=await account(client,{...user,role:'staff'},()=>true).balance();
  assert.equal(data.remaining,15);assert.equal(data.quota,20);assert.ok(!('paid' in data));
});
test('account switch drops the whole ledger, no demo or local requests',async()=>{
  let active=true;
  const {client}=fixture('user',()=>{active=false;});
  await assert.rejects(account(client,user,()=>active).balance());
  for(const overrides of [{demo:true},{local:true},{scope:'server:other'}])
    assert.throws(()=>account(client,{...user,...overrides},()=>true));
});
test('self password change sends current and new password to auth only and verifies returned user',async()=>{
  const calls=[];
  const client={auth:{updateUser:async v=>{calls.push(v);return {data:{user:{id:calls.length===1?id:'other'}}};}}};
  const adapter=account(client,user,()=>true);
  assert.equal((await adapter.changePassword('','example-new')).ok,false);
  assert.equal((await adapter.changePassword('example-old','example-new')).ok,true);
  assert.deepEqual(calls[0],{current_password:'example-old',password:'example-new'});
  assert.equal((await adapter.changePassword('example-old','example-new')).ok,false);
});
