'use strict';
if(sampleMode){
 const providers=[['google_translate','nmt',6,8],['deepseek','deepseek-chat',5,1.4],['openai','gpt-4o-mini',4,3.5],['gemini','gemini-flash',5,1.8],['deepl','latency_optimized',4,15]];
 const models=providers.flatMap(([provider,model,n,price_per_million_chars],i)=>Array.from({length:n},(_,j)=>({provider,model,name:vendors[provider]+' API '+String(j+1).padStart(2,'0'),credential_slot:j+1,max_parallel:12-j,weight:50-j*4,avg_latency_ms:(i===0&&j===3||i===2&&j===2?560:175)+i*11+j*7,configured:true,enabled:true,priority:i+1,price_per_million_chars,id:'sample'+i+'-'+j})));
 const merchants=['海风贸易','远山科技','蓝湾出海','云帆物流'].map((name,i)=>({id:'demo'+i,name,enabled:true,characters:180000*(i+1),balance_cents:14560}));
 const orders=merchants.map((m,i)=>({merchant_id:m.id,id:'HT-1000'+i,product_name:['团队套餐','字符加油包','余额充值','团队套餐'][i],usd_cents:[9900,4900,10000,9900][i],method:'测试',status:i===2?'pending':'credited'}));
 data={me:{role:'admin',id:'demo',name:'示例管理员'},merchants,orders,users:merchants.map((m,i)=>({id:'user'+i,role:'merchant',enabled:i!==3,name:['林经理','陈经理','赵经理','周经理'][i],merchant_id:m.id})),agents:[],plans:[],threads:[{subject:'如何补充翻译字符？',id:'demoThread',status:'open',merchant_id:'demo0'}],messages:[{thread_id:'demoThread',sender_id:'user0',sender_role:'merchant',body:'你好，这个月套餐里的字符快用完了，可以只加购字符吗？'},{thread_id:'demoThread',sender_id:'demo',sender_role:'admin',body:'可以，在「套餐与字符」中选择字符加油包即可。'}],ledger:[],collections:[],inbox:{counts:[]},audit:[],operations:[],entitlements:[],commissions:[],translation:{},client:{models,staff:[],ports:[]},usage:{merchants:merchants.map((m,i)=>({...m,used:500000-100000*i,remaining:m.characters,today_used:21450+i*1125,reserved:0,estimated_cost_micro_usd:(i+1)*1250000}))}};
 navs.admin.unshift(['monitor','','路由监控']);
 navs.admin=navs.admin.filter(([k])=>['monitor','overview','translation','usage','orders','merchants','users','support','notifications'].includes(k));
 document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();toast('示例只读。登录真实工作台后可保存配置。')},true);
 setupTemplates();
 render();
}
