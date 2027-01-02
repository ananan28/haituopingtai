'use strict';
const roleMenus={
 merchant:[['工作台',{overview:'商户总览',usage:'字符用量'}],['团队与翻译',{employees:'员工与权限',ports:'聊天账号',chat:'翻译联调'}],['订购与账单',{products:'套餐与字符包',orders:'充值与订单',ledger:'账户账本'}],['服务',{support:'联系人工客服'}]],
 agent:[['工作台',{overview:'代理总览'}],['渠道管理',{merchants:'我的商户',agents:'下级代理',invitations:'邀请链接'}],['业务与结算',{products:'套餐目录',orders:'商户订单',commissions:'佣金结算'}]],
 finance:[['工作台',{overview:'财务总览',usage:'用量与成本'}],['收款与核对',{orders:'充值审核',ledger:'订单账本',collections:'收款配置'}],['渠道财务',{commissions:'佣金审核'}]],
 support:[['工作台',{overview:'接待总览',queue:'服务队列',support:'会话工作台'}],['客户服务',{directory:'商户查询',history:'历史会话'}]],
 ops:[['工作台',{overview:'运行总览',health:'线路健康'}],['运维管理',{operations:'维护任务',audit:'操作审计'}]]
};
const labelsWS={merchant:'商户端',agent:'代理端',finance:'财务端',support:'客服端',ops:'运维端'};
Object.assign(strokes,{health:strokes.operations,queue:strokes.support,directory:strokes.merchants,history:strokes.audit,invitations:strokes.agents});
for(const [role,sections] of Object.entries(roleMenus)){
 if(!sampleMode)sections.push(['个人设置',{security:'账号安全'}]);
 navs[role]=sections.flatMap(([,items])=>Object.entries(items).map(([k,v])=>[k,'',v]));
}
function roleSwitcher(r){
 return sampleMode?`<select aria-label="切换演练角色" id="switch-work">${Object.entries(labelsWS).map(([k,v])=>`<option value="${k}" ${r===k?'selected':''}>${v} · 演练</option>`).join('')}</select>`:`<div class="rolechip">${icon('users')} ${labelsWS[r]}</div>`
}
function roleTools(r){
 return `<div class="comm-tools"></div><a href="${sampleMode?'/console.html':'/work.html?role='+r}">${sampleMode?'登录工作台':'进入演练'}</a>`
}
const wsUnread=()=>total(data.inbox.counts,'unread');
const openThreads=()=>data.threads.filter(t=>t.status==='open');
const wsPending=()=>data.orders.filter(o=>o.status==='pending');
const requestsWS=()=>data.invitation.requests||[];
function roleBadge(k){
 const n=({orders:wsPending().length,queue:openThreads().length,support:wsUnread(),operations:data.operations.filter(x=>x.status!=='done').length,commissions:requestsWS().filter(x=>x.status==='requested').length})[k];return n?`<em>${n}</em>`:''
}
const wsView=view,wsBind=bind;
const item=(rows,id)=>rows.find(v=>v.id===id);
const safeMetric=(k,v,n)=>card(k,esc(v),n);
const countOf=(list,k)=>list.filter(v=>v.status===k).length;
const segment=(items)=>`<div class="steps">${items.map(([key,t,caption],i)=>`<button data-go="${key}"><i>${icon(key)}</i><span><b>${esc(t)}</b><small>${esc(caption)}</small></span>›</button>`).join('')}</div>`;
function weekView(){
 const w=data.week||[];
 return block(data.me.role==='merchant'?'七日已确认充值':'七日已确认订单金额',w.length===7?lineChart(w.map(x=>x.amount/100),w.map((x,i)=>w.slice(0,i+1).reduce((a,b)=>a+b.amount,0)/(100*(i+1))).map(x=>+x.toFixed(2)),'每日金额','截至当日均值'):'<p>尚无统计</p>',go('orders','查看订单'))
}
function queueTable(list){
 return table(['会话','商户','当前状态','最近消息','操作'],list.map(t=>{
  const last=data.messages.filter(m=>m.thread_id===t.id).at(-1);
  return [esc(t.subject)+unreadTag(t.id),merchantName(t.merchant_id),status(t.status==='active'?'receiving':t.status),esc(date(last?.created_at||t.created_at)),`<button data-ticket="${t.id}">${t.status==='closed'?'查看记录':t.status==='open'?'查看咨询':t.assigned_to===data.me.id?'继续接待':'查看会话'}</button>`]
 }))
}
function opsTable(list){
 return table(['任务','进度','创建时间','操作'],list.map(t=>[esc(t.title),status(t.status==='active'?'receiving':t.status).replace('接待中','处理中'),esc(date(t.created_at)),`<button data-task="${t.id}">查看 / 更新</button>`]))
}
function healthRows(){
 return (data.health||[]).map(v=>({...v,state:!v.enabled?'已停用':new Date(v.cooldown_until)>new Date()?'冷却中':v.failures?'有失败记录':v.successes?'运行正常':'暂无样本'}))
}
function healthTable(rows){
 return table(['模型 / API','近 1 小时','成功 / 失败','平均耗时','并发','操作'],rows.map(m=>[esc(m.name)+' · '+esc(m.model),esc(m.state),num(m.successes)+' / '+num(m.failures),m.avg_latency_ms?num(m.avg_latency_ms)+' ms':'—',num(m.active)+' / '+num(m.max_parallel),`<button data-fault="${m.id}">登记排查</button>`]))
}
function businessOverview(r){
 const m=data.merchants[0],u=data.usage.merchants[0],pending=wsPending(),requests=requestsWS(),week=data.week||[],tasks=data.operations,health=healthRows(),tickets=data.threads;
 let stats='',left='',right='',bottom='';
 if(r==='merchant'){
 stats=card('剩余字符',num(u?.remaining),'仅按翻译字符计量')+card('今日已用',num(u?.today_used),'成功翻译 · UTC')+card('测试余额',usd(m?.balance_cents),pending.length+' 笔待核对')+card('员工账号',cx().staff.length,'已登记 '+cx().ports.length+' 个聊天账号');
 left=weekView();
 right=block('常用操作',segment([['employees','添加员工','设置模型与字符额度'],['chat','测试翻译','自由选择市场语言'],['products','补充字符','套餐和独立字符包'],['support','联系人工客服','新建咨询，查看回复']]));
 bottom=block('我的套餐与加购记录',table(['商品','发放字符','有效期至','来源订单'],data.entitlements.map(x=>[esc(x.name),num(x.characters),esc(date(x.expires_at)),esc(short(x.order_id))])),go('products','购买字符包'))
 }else if(r==='agent'){
 const self=item(data.agents,data.me.agent_id);
 stats=card('名下商户',data.merchants.length,'直属 '+data.merchants.filter(m=>m.agent_id===self?.id).length+' 家')+card('直属下级',data.agents.filter(a=>a.parent_id===self?.id).length,'直属佣金率 '+(self?.commission_bps||0)/100+'%')+card('七日渠道入账',usd(total(week,'amount')),'含下级商户 · 测试')+card('可申请佣金',usd(total(data.commissions.filter(c=>c.status==='test_accrued'&&!c.request_id),'usd_cents')),'仅计直属套餐和字符包');
 left=weekView();
 right=block('渠道管理',segment([['invitations','邀请商户入驻','查看有效期与注册次数'],['agents','添加下级代理','维护直属代理资料和比例'],['merchants','管理名下商户','区分直属和下级归属'],['commissions','申请结算','跟踪财务审核进度']]));
 bottom=block('最新渠道订单',orderTable(data.orders.slice(0,5)),go('orders','全部订单'))
 }else if(r==='finance'){
 stats=card('今日测试入账',usd(week.at(-1)?.amount),'UTC · 已确认')+card('近七日入账',usd(total(week,'amount')),total(week,'count')+' 笔测试订单')+card('待核对金额',usd(total(pending,'usd_cents')),'最近订单中 '+pending.length+' 笔待核对')+card('待审佣金',usd(total(requests.filter(x=>x.status==='requested'),'usd_cents')),'不产生实际转账');
 left=weekView();
 right=block('财务处理',segment([['orders','充值审核','核对商户、商品和金额'],['ledger','订单账本','按订单核对发放结果'],['collections','收款配置','管理公开收款信息草稿'],['commissions','佣金审核','核对申请与测试凭证']]));
 bottom=block('待核对订单',orderTable(pending.slice(0,5)),go('orders','全部订单'))
 }else if(r==='support'){
 const mine=tickets.filter(t=>t.status==='active'&&t.assigned_to===data.me.id);
 stats=card('待接待',openThreads().length,'等待人工响应')+card('我的接待',mine.length,'可以退回公共队列')+card('未读消息',wsUnread(),'按当前账号统计')+card('已结束',countOf(tickets,'closed'),'最近 200 条会话内');
 left=block('等待接待',queueTable(openThreads().slice(0,5)),go('queue','全部队列'));
 right=block('客服工作',segment([['support','会话工作台','接待、回复、结束会话'],['directory','商户查询','按商户筛选咨询记录'],['history','历史会话','回看已结束的咨询']]));
 bottom=block('我的接待',queueTable(mine))
 }else{
 stats=card('已启用 API',health.filter(m=>m.enabled).length,'共 '+health.length+' 条线路')+card('近一小时失败',num(total(health,'failures')),'按调用尝试计数')+card('待处理任务',countOf(tasks,'planned'),'最近 100 条任务内')+card('处理中',countOf(tasks,'active'),'已完成 '+countOf(tasks,'done')+' 项');
 left=block('维护进度',barList([['待处理',countOf(tasks,'planned')],['处理中',countOf(tasks,'active')],['已完成',countOf(tasks,'done')]]),go('operations','任务列表'));
 right=block('运维工具',segment([['health','检查线路','并发、失败与冷却状态'],['operations','登记维护','启动、更新和关闭任务'],['audit','操作审计','搜索或导出事件']]));
 bottom=block('尚未完成的任务',opsTable(tasks.filter(t=>t.status!=='done').slice(0,5)),go('operations','查看全部'))
 }
 return `<div class="cards">${stats}</div><div class="grid">${left}${right}</div>${bottom}`
}
function ticketDesk(r){
 const active=item(data.threads,thread)||data.threads[0];
 const allow=r==='merchant'||active?.assigned_to===data.me.id;
 let html=chatView();
 if(r==='support'&&active&&active.status!=='closed'){
 html=html.replace(/<button data-thread-state="active">接待<\/button><button data-thread-state="closed">结束<\/button>/,active.status==='open'?'<button class="primary" data-thread-state="active">接待</button>':allow?'<button data-thread-state="open">退回队列</button><button data-thread-state="closed">结束</button>':'<span class="tag">其他客服接待中</span>');
 if(!allow)html=html.replace(/<form class="compose"[\s\S]*?<\/form>/,'<p class="muted wait">'+(active.status==='open'?'点击「接待」后可回复商户。':'当前会话由其他客服处理。')+'</p>');
 }
 return html
}
function businessOrders(r){
 const title=({finance:'最近充值订单',merchant:'我的订单',agent:'商户订单'})[r];
 const list=data.orders;
 return filters()+block(title,table(['订单 / 时间','商户','商品','金额','方式','状态','操作'],list.map(o=>[
 esc(short(o.id))+'<small>'+esc(date(o.created_at))+'</small>',merchantName(o.merchant_id),esc(o.product_name||'余额充值'),usd(o.usd_cents),esc(o.method),status(o.status),
 `<button data-order="${o.id}">${o.status==='pending'&&r==='finance'?'核对入账':'详情'}</button> ${o.status==='pending'&&r!=='agent'?`<button data-cancel-order="${o.id}">取消订单</button>`:''}`
 ])),r==='merchant'?'<div class="actions"><button class="primary" id="recharge">余额充值</button>'+go('products','购买字符')+'</div>':'')+'<p class="muted limit-note">显示最近 200 笔。仅供测试，不要向任何地址付款。</p>'
}
function channelView(){
 const me=data.me.agent_id;
 if(page==='merchants')return filters()+block('名下商户',table(['商户','归属','字符余额','状态','操作'],data.merchants.map(m=>[esc(m.name),esc(item(data.agents,m.agent_id)?.name||'—'),num(m.characters),status(m.enabled?'active':'disabled'),`<button data-company="${m.id}">详情</button> ${m.agent_id===me?`<button data-rename="${m.id}">修改名称</button>`:''}`])), '<div class="actions">'+go('invitations','邀请注册')+'<button class="primary" id="add-merchant">新增直属商户</button></div>');
 return filters()+block('下级代理',table(['代理名称','上级','佣金比例','状态','操作'],data.agents.filter(a=>a.id!==me).map(a=>[esc(a.name),esc(item(data.agents,a.parent_id)?.name),a.commission_bps/100+'%',status(a.enabled?'active':'disabled'),a.parent_id===me?`<button data-child="${a.id}">编辑资料</button>`:'间接下级'])), '<button id="add-child" class="primary">新增下级代理</button>')+'<p class="muted limit-note">可维护直属下级，佣金比例不得超过自己的比例。新建资料后由平台分配登录账号。</p>'
}
view=function(){
 const r=data.me.role;
 if(!roleMenus[r])return wsView();
 switch(page){
 case 'overview':return businessOverview(r);
 case 'orders':return businessOrders(r);
 case 'support':return ticketDesk(r);
 case 'queue':case 'history':return filters()+block(page==='queue'?'未结束的会话':'已结束的会话',queueTable(data.threads.filter(t=>(page==='history')===(t.status==='closed'))),go('support','会话工作台'));
 case 'directory':return filters()+block('商户与咨询',table(['商户','咨询数','待接待','操作'],data.merchants.map(m=>{
  const list=data.threads.filter(t=>t.merchant_id===m.id);return [esc(m.name),list.length,countOf(list,'open'),`<button data-history="${m.id}">查询会话</button>`]
 })));
 case 'agents':case 'merchants':return channelView();
 case 'invitations':return (sampleMode?'<div class="notice">演练链接仅用于查看示例。招募真实测试商户请登录代理工作台后生成链接。</div>':'')+invitationsView().replace('商户验证邮箱后自动归属当前代理','商户验证邮箱、登录并确认注册后归属当前代理');
 case 'operations':return filters()+block('维护任务 · 最近 100 条',opsTable(data.operations),'<button class="primary" id="add-operation">登记维护</button>');
 case 'health':return filters()+block('线路健康',healthTable(healthRows()),'<button id="probe">检查服务连接</button>')+'<p class="muted limit-note">连接检查只读取业务服务状态。线路状态来自近一小时的实际请求记录，不主动调用供应商。</p>';
 case 'usage':{
 const u=data.usage.merchants[0];
 let html=usageView();
 if(r==='merchant'&&u)html=html.replace('商户字符明细</h2>',`商户字符明细</h2><button data-threshold="${u.id}">低额度提醒</button>`);
 return filters()+html.replace('8秒自动检查更新',sampleMode?'随演练更新':'每 8 秒检查更新').replace('统计来自服务端已结算请求',sampleMode?'当前为演练数据':'统计来自服务端已结算请求')
 }
 case 'audit':case 'ledger':case 'ports':return filters()+wsView();
 case 'collections':return (sampleMode?'<div class="notice">演练只在当前标签页保留，请勿填写真实收款信息。</div>':'')+wsView();
 case 'commissions':return filters()+wsView().replace('测试应计佣金','累计测试佣金');
 case 'employees':return filters()+wsView().replace('id="new-employee"',sampleMode?'id="mock-employee"':'id="new-employee"');
 case 'products':return r==='agent'?wsView().replace(/<div class="tile [^"]*">/g,(x,offset,str)=>x+`<button class="quote" data-quote="${str.slice(0,offset).split('class="tile ').length-1}">查看报价</button>`):wsView();
 case 'chat':{
 const html=wsView();
 if(sampleMode)return html.replace('调用真实翻译服务','演练字符计量').replace('尚未填写模型密钥时，接口会明确拒绝，并且不会扣除字符。不会使用示例译文冒充真实翻译。','演练只统计字符，不发送原文或返回译文。');
 return (cx().ports.length?'':block('请先登记一个聊天账号','',go('ports','登记账号')))+html
 }
 default:return wsView()
 }
};
function workspaceDialog(title,content){
 dialog(title,content,async()=>{},'关闭');
 const el=$('#modal');el.querySelectorAll('[data-ticket]').forEach(b=>b.onclick=()=>{el.innerHTML='';thread=b.dataset.ticket;jump('support')})
}
function agentForm(a){
 const max=(item(data.agents,data.me.agent_id)?.commission_bps||0)/100;
 dialog(a?'编辑直属代理':'新增下级代理',`<label>代理名称</label><input name="name" required maxlength="100" value="${esc(a?.name)}"><label>佣金比例（最高 ${max}%）</label><input name="rate" required type="number" min="0" max="${max}" step="0.01" value="${a?a.commission_bps/100:Math.min(5,max)}"><p>仅影响后续入账，历史佣金保留。</p>`,v=>api(a?'agency_edit':'agent_save',{id:a?.id,name:v.name,commission_bps:Math.round(v.rate*100)}))
}
function maintenance(t,m){
 const next={planned:['active','开始处理'],active:['done','完成任务'],done:['active','重新打开']};
 dialog(t?'更新维护任务':'登记排查任务',`<label>任务名称</label><input name="title" maxlength="200" required ${t?'readonly':''} value="${esc(t?.title||('排查 '+m.name))}"><label>进度</label><select name="status">${t?`<option value="${t.status}">保持当前状态</option><option value="${next[t.status][0]}">${next[t.status][1]}</option>`:'<option value="planned">待处理</option><option value="active">处理中</option>'}</select><label>维护记录</label><textarea name="note" maxlength="2000">${esc(t?t.note:m.provider+' / '+m.model+' · 近一小时失败 '+m.failures+' 次')}</textarea>`,async v=>{
  await api(t?'operation_update':'operation_save',{...v,id:t?.id,previous:t?.status});if(!t){page='operations';history.replaceState(null,'','#operations')}
 })
}
bind=function(){
 wsBind();const r=data.me.role;if(!roleMenus[r])return;
 const on=(selector,act)=>document.querySelectorAll(selector).forEach(b=>b.onclick=()=>act(b.dataset,b));
 if($('#switch-work'))$('#switch-work').onchange=e=>window.switchDemo(e.target.value);
 on('[data-export]',downloadRows);
 if($('#find-row'))$('#find-row').oninput=e=>{
  const term=e.target.value.trim().toLowerCase();
  document.querySelectorAll('.stage table tbody tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(term))
 };
 on('[data-company]',d=>{
  const m=item(data.merchants,d.company),orders=data.orders.filter(o=>o.merchant_id===m.id);
  workspaceDialog('商户详情 · '+m.name,`<p>剩余 ${num(m.characters)} 字符 · 测试余额 ${usd(m.balance_cents)}</p>${table(['订单','商品','金额','状态'],orders.map(o=>[esc(short(o.id)),esc(o.product_name||'余额充值'),usd(o.usd_cents),status(o.status)]))}`)
 });
 on('[data-rename]',d=>dialog('修改直属商户名称',`<label>商户名称</label><input name="name" maxlength="100" required value="${esc(item(data.merchants,d.rename).name)}">`,v=>api('merchant_rename',{id:d.rename,name:v.name})));
 on('#add-child',()=>agentForm());on('[data-child]',d=>agentForm(item(data.agents,d.child)));
 on('[data-quote]',d=>{const p=data.plans[+d.quote];workspaceDialog('商品报价',`<p>${esc(p.name)} · ${usd(p.price_cents)} / ${p.days} 天</p><p>${num(p.characters)} 字符 · 不限平台及聊天账号</p><p>按直属费率预计测试佣金 ${usd(Math.floor(p.price_cents*(item(data.agents,data.me.agent_id)?.commission_bps||0)/10000))}</p>`)});
 on('[data-ticket]',d=>{thread=d.ticket;jump('support')});
 on('[data-history]',d=>workspaceDialog('咨询记录 · '+item(data.merchants,d.history).name,queueTable(data.threads.filter(t=>t.merchant_id===d.history))));
 on('[data-task]',d=>maintenance(item(data.operations,d.task)));
 on('[data-fault]',d=>maintenance(null,item(healthRows(),d.fault)));
 on('#probe',async(_,b)=>{b.disabled=true;try{const start=performance.now();const snapshot=await api('snapshot');if(snapshot.me.role!=='ops')throw Error('权限已变更');toast(sampleMode?'演练服务正常，未请求业务库':'业务接口可达 · '+Math.ceil(performance.now()-start)+' ms')}catch(e){toast(e.message)}finally{b.disabled=false}});
 on('[data-cancel-order]',d=>{const o=item(data.orders,d.cancelOrder);dialog('取消待核对订单',`<p>${esc(o.product_name||'余额充值')} · ${usd(o.usd_cents)}</p><p>取消后不能继续入账。</p>`,()=>api('order_cancel',{id:o.id}),'确认取消订单')});
 on('[data-threshold]',d=>{
  const m=item(data.usage.merchants,d.threshold);
  dialog('低额度提醒',`<label>字符少于或等于以下数量时提醒</label><input name="threshold" type="number" min="0" required value="${m.low_quota_threshold}">`,v=>api('cost_policy',{merchant_id:m.id,threshold:Number(v.threshold),daily_limit:m.daily_char_limit}))
 });
 on('#mock-employee',()=>dialog('添加演练员工','<label>员工姓名</label><input required name="name" maxlength="100"><label>字符上限</label><input name="limit" required type="number" min="0" value="100000">',v=>api('user_create',v)));
 if(r==='merchant')on('[data-staff-quota]',d=>{
  const s=item(cx().staff,d.staffQuota),groups=groupAPIs(cx().models);
  dialog('员工字符与模型',`<label>累计字符上限（已用 ${num(s.char_used)}）</label><input name="limit" required type="number" min="0" value="${s.char_limit}"><p>勾选可用模型，取消全部勾选将暂停翻译。语言由员工自由选择。</p>${groups.map((g,i)=>`<label><input type="checkbox" name="pool${i}" ${s.allowed_model_ids===null||g.some(x=>s.allowed_model_ids.includes(x.id))?'checked':''}> ${esc(g[0].model)} · ${g.length} 条 API</label>`).join('')||'<p>尚未授权模型，保存仅更新字符上限。</p>'}`,v=>api('staff_quota',{id:s.id,limit:Number(v.limit),...(groups.length?{allowedModels:groups.flatMap((g,i)=>v['pool'+i]?g.map(x=>x.id):[])}:{})}))
 });
 if(page==='chat'&&sampleMode)$('#translation-test textarea').placeholder='输入文字演练字符扣减，不会发送到供应商';
};
