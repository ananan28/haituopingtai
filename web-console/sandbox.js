'use strict';
if(sampleMode){
 const providers=[['google_translate','nmt',6,8],['deepseek','deepseek-chat',5,1.4],['openai','gpt-4o-mini',4,3.5],['gemini','gemini-flash',5,1.8],['deepl','latency_optimized',4,15]];
 const models=providers.flatMap(([provider,model,n,price_per_million_chars],i)=>Array.from({length:n},(_,j)=>({provider,model,name:vendors[provider]+' API '+String(j+1).padStart(2,'0'),credential_slot:j+1,max_parallel:12-j,weight:50-j*4,avg_latency_ms:(i===0&&j===3||i===2&&j===2?560:175)+i*11+j*7,configured:true,enabled:true,priority:i+1,price_per_million_chars,id:'sample'+i+'-'+j})));
 const merchants=['海风贸易','远山科技','蓝湾出海','云帆物流'].map((name,i)=>({id:'demo'+i,name,enabled:true,characters:180000*(i+1),balance_cents:14560}));
 const orders=merchants.map((m,i)=>({merchant_id:m.id,id:'HT-1000'+i,product_name:['团队套餐','字符加油包','余额充值','团队套餐'][i],usd_cents:[9900,4900,10000,9900][i],method:'测试',status:i===2?'pending':'credited'}));
 data={me:{role:'admin',id:'demo',name:'示例管理员'},merchants,orders,users:merchants.map((m,i)=>({id:'user'+i,role:'merchant',enabled:i!==3,name:['林经理','陈经理','赵经理','周经理'][i],merchant_id:m.id})),agents:[],plans:[],threads:[{subject:'如何补充翻译字符？',id:'demoThread',status:'open',merchant_id:'demo0'}],messages:[{thread_id:'demoThread',sender_id:'user0',sender_role:'merchant',body:'你好，这个月套餐里的字符快用完了，可以只加购字符吗？'},{thread_id:'demoThread',sender_id:'demo',sender_role:'admin',body:'可以，在「套餐与字符」中选择字符加油包即可。'}],ledger:[],collections:[],inbox:{counts:[]},audit:[],operations:[],entitlements:[],commissions:[],translation:{},client:{models,staff:[],ports:[]},usage:{merchants:merchants.map((m,i)=>({...m,used:500000-100000*i,remaining:m.characters,today_used:21450+i*1125,reserved:0,estimated_cost_micro_usd:(i+1)*1250000}))}};
 const now=()=>new Date().toISOString(),uid=()=>crypto.randomUUID(),lookup=(a,id)=>a.find(v=>v.id===id);
 data.plans=[['入门套餐','plan',2900,500000],['团队套餐','plan',9900,2000000],['字符加油包','characters',4900,1000000]].map(([name,kind,price_cents,characters],i)=>({name,kind,price_cents,characters,id:'plan'+i,days:30}));
 data.agents.push({id:'coast',name:'华南合作中心',commission_bps:500,enabled:true});merchants[0].agent_id='coast';
 data.usage.merchants.forEach(m=>Object.assign(m,{low_quota_threshold:200000,daily_char_limit:0,recharge_needed:m.remaining<200000}));
 orders.forEach((o,i)=>Object.assign(o,{created_at:now(),kind:i===2?'balance':i===1?'characters':'plan',characters:i===2?0:i===1?1e6:2e6}));
 data.ledger=orders.filter(o=>o.status==='credited').map(o=>({...o,order_id:o.id,debit_account:'测试收款',credit_account:'测试销售'}));
 data.translation={routingMode:'balanced',retries:2,timeoutSeconds:10,fallbackEnabled:true};
 const lines=models.map((m,i)=>({id:m.id,enabled:true,latency:m.avg_latency_ms,active:(i*7+3)%m.max_parallel,ok:76+i*11,failed:i%3,rpm:i%8+3,cooldown:false,chars:2300+i*141,cost:Math.round((2300+i*141)*m.price_per_million_chars)}));
 const days=[249,398,309,475,351,592,247].map((amount,i)=>({date:new Date(Date.now()-(6-i)*86400000).toISOString().slice(5,10).replace('-','/'),revenue:amount*100,chars:total(lines,'chars'),cost:[108,171,96,205,78,265,0][i]*1000000}));
 const today=days[6];data.usage.merchants[0].today_used+=today.chars-total(data.usage.merchants,'today_used');today.cost=total(lines,'cost');
 data.metrics={at:now(),lines,days,events:[],prefs:{}};
 const sync=()=>{data.usage.merchants.forEach((m,i)=>{m.remaining=merchants[i].characters;m.recharge_needed=m.remaining<=m.low_quota_threshold});data.metrics.at=now()};
 function audit(action,target_id){data.audit.unshift({actor_id:'demo',action,target_id,created_at:now()})}
 const grants=new Map(merchants.map(m=>[m.id,new Set(models.map(x=>x.id))]));
 load=async()=>{sync();render()};
 api=async(action,v={})=>{
 const id=v.id||uid(),created_at=now(),row={...v,id,created_at};
 switch(action){
 case 'api_toggle':case 'pool_toggle':{
  const m=lookup(models,id);
  for(const x of models.filter(x=>x.id===id||action==='pool_toggle'&&m.provider===x.provider&&x.model===m.model)){
   x.enabled=v.enabled;const l=lookup(lines,x.id);l.enabled=v.enabled;if(!v.enabled)l.active=0
  }break}
 case 'model_save':{
  if(v.id){Object.assign(lookup(models,id),v);const l=lookup(lines,id);l.enabled=v.enabled;if(!v.enabled)l.active=0}
  else{models.push({...row,configured:true});grants.get('demo0').add(id);lines.push({id,active:0,ok:0,failed:0,rpm:0,chars:0,cost:0,latency:0,enabled:v.enabled})}break}
 case 'pool_grant':{
  const m=lookup(models,v.id),set=grants.get(v.merchant_id)||new Set();
  models.filter(x=>x.provider===m.provider&&x.model===m.model).forEach(x=>v.allowed?set.add(x.id):set.delete(x.id));grants.set(v.merchant_id,set);break}
 case 'merchant_save':merchants.push({...row,characters:0,balance_cents:0,enabled:true});data.usage.merchants.push({...row,used:0,today_used:0,daily_char_limit:0,low_quota_threshold:200000});break;
 case 'agent_save':data.agents.push({...row,enabled:true});break;
 case 'plan_save':data.plans.push({...row,characters:+v.characters,days:+v.days});break;
 case 'plan_edit':Object.assign(lookup(data.plans,id),v);break;
 case 'admin_prefs':data.metrics.prefs=v;break;
 case 'translation_save':data.translation=v;break;
 case 'user_create':if(v.role==='merchant'&&!v.merchant_id)throw Error('请选择商户');data.users.push({...row,enabled:true,merchant_id:v.role==='merchant'?v.merchant_id:null});break;
 case 'user_toggle':lookup(data.users,id).enabled=v.enabled;break;
 case 'operation_save':data.operations.unshift(row);break;
 case 'cost_policy':Object.assign(lookup(data.usage.merchants,v.merchant_id),{low_quota_threshold:v.threshold,daily_char_limit:v.daily_limit});break;
 case 'admin_order':{
  const p=lookup(data.plans,v.product_id);
  if(!orders.some(o=>o.request_key===v.request_key))orders.unshift({...row,status:'pending',usd_cents:p.price_cents,kind:p.kind,characters:p.characters,product_name:p.name});break}
 case 'order_credit_test':{
  const o=lookup(orders,id);if(o.status!=='pending')return;
  const m=lookup(merchants,o.merchant_id);
  o.status='credited';if(o.kind==='balance')m.balance_cents+=o.usd_cents;else m.characters+=o.characters;
  today.revenue+=o.usd_cents;
  data.ledger.unshift({...o,order_id:id,created_at,debit_account:'测试收款',credit_account:o.kind==='balance'?'测试余额':'测试销售'});break}
 case 'incoming':thread=id;data.threads.unshift({...row,subject:v.body.slice(0,24),status:'open'});data.messages.push({...row,sender_id:'merchant',sender_role:'merchant',thread_id:id});break;
 case 'message_send':if(!v.body)throw Error('请输入回复');data.messages.push({...row,sender_id:'demo',sender_role:'admin'});break;
 case 'thread_update':lookup(data.threads,id).status=v.status;break;
 default:throw Error('演练环境不支持此操作')
 }
 if(action==='pool_grant')toast(v.allowed?'已授权整个模型池':'已撤销模型池授权');audit(action,v.merchant_id||id);sync();return {id}
 };
 window.sendTrial=(action,id)=>{
 const entry=data.usage.merchants[0];
 if(action!=='clear'&&(merchants[0].characters<120||entry.daily_char_limit&&entry.today_used+120>entry.daily_char_limit))return toast('演练商户字符不足或超过今日上限');
 const m=lookup(models,id),p=data.translation,match=x=>x.model===m.model&&x.provider===m.provider;
 if(action==='clear'){lines.forEach(x=>{x.cooldown=false});render();return toast('故障已恢复，已停用的线路仍保持停用')}
 if(action!=='run'&&!m.enabled)return toast('该线路已停用，未发起请求');
 if(action!=='run')for(const x of models.filter(v=>v.enabled&&(action==='pool'?match(v):v.id===id))){
  const l=lookup(lines,x.id);l.cooldown=true;l.failed++;l.active=0;l.lastError=now()
 }
 const score=m=>p.routingMode==='priority'?m.priority:p.routingMode==='latency'?m.ms:(1+m.active)/m.max_parallel/m.weight;
 const available=currentLines().filter(x=>grants.get('demo0').has(x.id)&&x.enabled&&x.configured&&!x.cooldown&&x.load<100&&(p.fallbackEnabled||match(x)));
 const candidate=available.sort((a,b)=>Number(match(b))-Number(match(a))||score(a)-score(b))[0];
 if(!candidate){render();return toast('没有符合当前切换策略的 API，本次未计费')}
 const l=lookup(lines,candidate.id),cost=Math.round(120*candidate.price_per_million_chars);
 l.ok++;l.rpm++;l.latency||=185;l.chars+=120;l.cost+=cost;today.cost+=cost;today.chars+=120;
 entry.today_used+=120;entry.used+=120;entry.estimated_cost_micro_usd+=cost;merchants[0].characters-=120;sync();
 if(action!=='run'){data.metrics.events.unshift({previous:id,model_id:candidate.id,created_at:now(),succeeded:true});monitorTab='flow'}
 audit(action,candidate.id);render();toast('演练成功 · '+candidate.name+' · 120 字符');return candidate.id
 };
 audit('演练初始化','demo');render();
}
