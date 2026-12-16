'use strict';
// Server adapter. No credential, ledger owner or debit amount comes from the view.
function account(client,user,current){
  if(!client||!user?.id||user.local||user.demo||user.scope!=='server:'+user.id||!current())throw Error('Server account required');
  const staff=user.role==='staff';
  const count=n=>{
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid character count');
    return n;
  };
  async function balance(){
    const wallet=staff?client.from('staff_accounts').select('char_quota,char_used,status').eq('id',user.id):
      client.from('wallets').select('free_chars,paid_chars').eq('user_id',user.id);
    const [funds,ledger]=await Promise.all([
      wallet.single(),
      client.from('usage_records').select('created_at,account_id,chars,target_lang').eq('user_id',user.id)
        .eq('kind','translate').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(20)
    ]);
    if(!current()||funds.error||ledger.error||!funds.data||!Array.isArray(ledger.data))throw Error('Account unavailable');
    const f=funds.data;
    if(staff&&f.status!=='active')throw Error('Account inactive');
    const remaining=count(staff?count(f.char_quota)-count(f.char_used):count(f.free_chars)+count(f.paid_chars));
    const entries=ledger.data.map(e=>({
      date:new Date(e.created_at).toISOString(),chars:count(e.chars),language:e.target_lang||'—',
      port:user.accounts?.find(a=>a.id===e.account_id)?.name||'历史端口'
    }));
    return {ok:true,remaining,staff,entries,...(staff?{quota:f.char_quota}:{free:f.free_chars,paid:f.paid_chars})};
  }
  async function changePassword(previous,password){
    if(typeof previous!=='string'||!previous||previous.length>1024||typeof password!=='string'||
       password.length<6||password.length>1024||previous===password)return {ok:false,error:'请检查当前密码并设置不同的新密码'};
    const {data,error}=await client.auth.updateUser({current_password:previous,password});
    if(!current()||error||data?.user?.id!==user.id)return {ok:false,error:'改密未确认，请检查当前密码或重新登录'};
    return {ok:true};
  }
  return {balance,changePassword};
}
module.exports={account};
