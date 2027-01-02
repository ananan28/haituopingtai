'use strict';
if(sampleMode){
 const at=(n=0)=>new Date(Date.now()-86400000*n).toISOString(),uid=()=>crypto.randomUUID();
 const me={merchant:{merchant_id:'co'},agent:{agent_id:'ag'},support:{},ops:{},finance:{}};
 const agents=[{id:'ag',name:'海岸渠道',commission_bps:1000,enabled:true},{id:'child',name:'远山伙伴',parent_id:'ag',commission_bps:500,enabled:true}];
 const merchants=['海风贸易','云帆物流','蓝湾出海'].map((name,i)=>({id:['co','sky','blue'][i],agent_id:i===2?'child':'ag',name,balance_cents:12450+i*3000,characters:580000-i*240000,enabled:true}));
 const plans=[['起航套餐','plan',2900,500000],['团队套餐','plan',9900,2000000],['字符加油包','characters',4900,1000000]].map(([name,kind,price_cents,characters],i)=>({name,kind,price_cents,characters,id:'plan'+i,days:30}));
 const usage=merchants.map((m,i)=>({...m,low_quota_threshold:120000,daily_char_limit:0,today_used:20800+i*1200,used:420000+i*10000,estimated_cost_micro_usd:1800000+i*350000,reserved:0}));
 const orders=[],ledger=[],entitlements=[],commissions=[],requests=[],invites=[],threads=[],messages=[],audit=[],operations=[];
 const collections=['TRC20','ERC20','BTC','ALIPAY'].map((id,i)=>({id,label:['USDT · TRC20','USDT · ERC20','Bitcoin','支付宝'][i],address:''}));
 const client={staff:[{name:'林晓',char_limit:200000,char_used:31000,enabled:true,id:'staff1',merchant_id:'co',allowed_model_ids:null}],models:[{id:'a',provider:'google_translate',name:'Google 翻译',model:'nmt'},{id:'b',name:'DeepSeek',provider:'deepseek',model:'deepseek-chat'}],ports:[{id:'p1',name:'东南亚售前',channel:'whatsapp',merchant_id:'co'}]};
 const health=['Google 翻译','DeepSeek','OpenAI','Gemini','DeepL'].map((name,i)=>({id:'h'+i,name:name+' API 01',model:['nmt','deepseek-chat','gpt-4o-mini','gemini-flash','latency_optimized'][i],provider:name,enabled:true,active:i+1,failures:i===1?3:0,successes:500-i*44,max_parallel:12,avg_latency_ms:126+i*32}));
 const seen={};let role='merchant';
 function pay(o,stamp=at(),apply=true){
  if(o.status!=='pending')return;
  const m=item(merchants,o.merchant_id);o.status='credited';o.credited_at=stamp;
  ledger.unshift({order_id:o.id,merchant_id:m.id,created_at:stamp,usd_cents:o.usd_cents,debit_account:'测试收款',credit_account:o.kind==='balance'?'商户余额':'商品收入'});
  if(o.kind==='balance'){if(apply)m.balance_cents+=o.usd_cents;return}
  if(apply)m.characters+=o.characters;
  entitlements.unshift({merchant_id:m.id,order_id:o.id,characters:o.characters,name:o.product_name,expires_at:at(-30)});
  commissions.unshift({id:uid(),order_id:o.id,agent_id:m.agent_id,usd_cents:Math.floor(o.usd_cents*item(agents,m.agent_id).commission_bps/10000),status:'test_accrued'})
 }
 function makeOrder(v,m='co',stamp=at()){
  const p=item(plans,v.product_id);
  const o={id:uid(),merchant_id:m,created_at:stamp,status:'pending',product_name:p?.name,kind:p?.kind||'balance',characters:p?.characters||0,usd_cents:p?.price_cents||v.usd_cents,method:v.method,request_key:v.request_key};orders.unshift(o);return o
 }
 function message(id,body,sender=role,stamp=at()){messages.push({id:uid(),thread_id:id,body,sender_id:sender,sender_role:sender,created_at:stamp})}
 function start(m,subject,body,st='open',n=0){
  const id=uid();threads.unshift({id,merchant_id:m,subject,status:st,assigned_to:st==='open'?null:'support',created_at:at(n)});message(id,body,'merchant',at(n));return id
 }
 for(let i=6;i>=0;i--){
  pay(makeOrder({product_id:plans[[0,1,2,2,1,0,1][i]].id,method:'TRC20'},'co',at(i)),at(i),false);
  if(i%2)pay(makeOrder({product_id:'plan1',method:'BTC'},'blue',at(i)),at(i),false)
 }
 makeOrder({product_id:'plan2',method:'ALIPAY'});
 const old=start('co','如何新增员工？','需要给同事创建子账号。','closed',2);message(old,'在员工与权限中点击创建员工账号。','support',1);
 start('sky','套餐有效期','请帮我查询套餐的有效期。','active');
 start('co','加购字符','你好，我能单独购买字符包吗？');
 operations.push({title:'检查模型池响应时间',id:'slow',status:'active',note:'复核延迟升高的线路',created_at:at(1)},{title:'桌面端兼容性回归',id:'mac',status:'planned',note:'优先检查 Mac',created_at:at()});
 audit.push({actor_id:'ops',action:'operation_save',target_id:'mac',created_at:at()});
 function scoped(){
  const mine=role==='merchant',scope=rows=>mine?rows.filter(o=>o.merchant_id==='co'):rows,visible=scope(orders);
  usage.forEach(u=>{u.remaining=item(merchants,u.id).characters;u.recharge_needed=u.remaining<=u.low_quota_threshold});client.characters=merchants[0].characters;
  const week=Array.from({length:7},(_,i)=>{
   const d=at(6-i).slice(0,10),rows=visible.filter(x=>x.credited_at?.startsWith(d));return {date:d.slice(5).replace('-','/'),amount:total(rows,'usd_cents'),count:rows.length}
  });
  const queue=mine||role==='support'?scope(threads):[];
  const counts=queue.map(t=>({thread_id:t.id,unread:messages.filter(m=>m.thread_id===t.id&&m.sender_id!==role&&m.created_at>(seen[role+t.id]||'')).length})).filter(c=>c.unread);
  data={me:{...me[role],role,id:role,name:labelsWS[role]+'演练员'},week,users:[],agents,merchants:mine?[merchants[0]]:merchants,plans,orders:visible,ledger:scope(ledger),entitlements:scope(entitlements),threads:queue,messages:messages.filter(m=>item(queue,m.thread_id)),inbox:{counts},client,usage:{merchants:mine?[usage[0]]:usage},health,operations,audit,collections,commissions:role==='agent'?commissions.filter(c=>c.agent_id==='ag'):commissions,invitation:{invites,requests}}
 }
 window.switchDemo=(r,initial=false)=>{
  if(!Object.hasOwn(me,r))r='merchant';role=r;thread=null;unread=0;
  if(!initial){page='overview';history.replaceState(null,'','?role='+r+'#overview')}
  document.title='海拓 · '+labelsWS[r]+'演练';scoped();render()
 };
 load=async()=>{scoped();render()};
 api=async(action,v={})=>{
  const id=v.id||uid(),row={...v,id,created_at:at()};let result={id};
  switch(action){
  case 'snapshot':return data;
  case 'client_context':return client;
  case 'inbox':seen[role+v.thread_id]=v.seen_at;scoped();return data.inbox;
  case 'user_create':client.staff.push({...row,merchant_id:'co',enabled:true,allowed_model_ids:null,char_limit:+v.limit,char_used:0});break;
  case 'user_toggle':item(client.staff,id).enabled=v.enabled;break;
  case 'staff_quota':Object.assign(item(client.staff,id),{allowed_model_ids:v.allowedModels,char_limit:v.limit});break;
  case 'port_save':client.ports.push({...row,merchant_id:'co'});break;
  case 'cost_policy':Object.assign(item(usage,v.merchant_id),{low_quota_threshold:v.threshold,daily_char_limit:v.daily_limit});break;
  case 'translate':{
   const n=Array.from(v.question).length;if(merchants[0].characters<n)throw Error('剩余字符不足');
   merchants[0].characters-=n;usage[0].used+=n;usage[0].today_used+=n;result={text:'演练扣减 '+n+' 字符，剩余 '+num(merchants[0].characters)+' 字符。未调用供应商。'};break}
  case 'order_create':if(!orders.some(o=>o.request_key===v.request_key))result=makeOrder(v);page='orders';history.replaceState(null,'','#orders');break;
  case 'order_cancel':if(item(orders,id).status!=='pending')throw Error('状态已变化');item(orders,id).status='cancelled';break;
  case 'order_credit_test':pay(item(orders,id));break;
  case 'collection_save':item(collections,id).address=v.address;break;
  case 'thread_create':result.id=start('co',v.subject,v.body);break;
  case 'thread_update':Object.assign(item(threads,id),{status:v.status,assigned_to:v.status==='open'?null:role});break;
  case 'message_send':if(!v.body)throw Error('请输入消息');message(v.thread_id,v.body);break;
  case 'agent_save':agents.push({...row,parent_id:'ag',enabled:true});break;
  case 'agency_edit':Object.assign(item(agents,id),v);break;
  case 'merchant_save':merchants.push({...row,agent_id:'ag',balance_cents:0,characters:0,enabled:true});usage.push({id,name:v.name,used:0,today_used:0,low_quota_threshold:1000});break;
  case 'merchant_rename':item(merchants,id).name=v.name;item(usage,id).name=v.name;break;
  case 'invite_create':invites.unshift({...row,enabled:true,expires_at:at(-7),uses:0});break;
  case 'invite_toggle':item(invites,id).enabled=v.enabled;break;
  case 'commission_request':{
   const rows=commissions.filter(c=>c.agent_id==='ag'&&!c.request_id);const amount=total(rows,'usd_cents');if(!amount)throw Error('暂无可申请的测试佣金');
   requests.unshift({...row,agent_id:'ag',usd_cents:amount,status:'requested'});rows.forEach(c=>Object.assign(c,{request_id:id,status:'test_requested'}));break}
  case 'commission_review':Object.assign(item(requests,id),v);if(v.status==='test_settled')commissions.filter(c=>c.request_id===id).forEach(c=>c.status=v.status);break;
  case 'operation_save':operations.unshift(row);break;
  case 'operation_update':Object.assign(item(operations,id),v);break;
  default:throw Error('演练不支持此操作')
  }
  audit.unshift({actor_id:role,action,target_id:result.id,created_at:at()});scoped();return result
 };
 window.switchDemo(new URL(location.href).searchParams.get('role'),true);
}
