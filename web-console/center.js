'use strict';
function lineChart(dataA,dataB,labelA='充值收入',labelB='API 成本',unit='$'){
const w=580,h=212,l=49,r=15,t=19,b=35,hi=Math.max(1,...dataA,...dataB)*1.12,xx=i=>l+i*(w-l-r)/(dataA.length-1),yy=v=>h-b-(v/hi)*(h-t-b);
const poly=arr=>arr.map((v,i)=>xx(i)+','+yy(v)).join(' ');
return '<svg class="linechart" role="img" aria-label="'+labelA+'与'+labelB+'七日走势" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="linefade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5785ed" stop-opacity=".26"/><stop offset="1" stop-color="#5785ed" stop-opacity="0"/></linearGradient></defs>'+Array.from({length:5},(_,i)=>{const v=hi*i/4,y=yy(v);return '<line class="chart-grid" x1="'+l+'" y1="'+y+'" x2="'+(w-r)+'" y2="'+y+'"/><text class="chart-axis" text-anchor="end" x="'+(l-6)+'" y="'+(y+3)+'">'+unit+Number(v.toFixed(2))+'</text>'}).join('')+'<polygon points="'+l+','+(h-b)+' '+poly(dataA)+' '+(w-r)+','+(h-b)+'" fill="url(#linefade)"/><polyline points="'+poly(dataA)+'" stroke="#5187e7" stroke-width="3" fill="none" stroke-linejoin="round"/><polyline points="'+poly(dataB)+'" stroke="#50b69a" stroke-width="3" fill="none" stroke-linejoin="round"/>'+dataA.map((v,i)=>'<circle cx="'+xx(i)+'" cy="'+yy(v)+'" r="3.4" fill="#5187e7"><title>'+labelA+' '+unit+v+'</title></circle><text class="chart-axis" x="'+xx(i)+'" y="'+(h-11)+'" text-anchor="middle">'+esc((data.me.role==='admin'?data.metrics.days:data.week)[i].date)+'</text>').join('')+'</svg><div class="legend"><span><i style="background:#5187e7"></i>'+labelA+'</span><span><i style="background:#50b69a"></i>'+labelB+'</span></div>'}
function donut(items,center,sub){let n=items.reduce((s,x)=>s+x[1],0),acc=0;const bg=items.map((x,i)=>{let st=acc;acc+=x[1]/(n||1)*100;return colors[i%colors.length]+' '+st+'% '+acc+'%'}).join(',');return '<div class="donutwrap"><div class="donut" style="background:conic-gradient('+bg+')"><div class="donutcenter"><b>'+center+'</b><span>'+sub+'</span></div></div><div class="donutlist">'+items.map((x,i)=>'<div class="donutrow"><span><i style="background:'+colors[i%colors.length]+'"></i>'+esc(x[0])+'</span><b>'+pct(x[1],n)+'%</b></div>').join('')+'</div></div>'}
function barList(items){let max=Math.max(...items.map(x=>x[1]),1);return '<div class="bars">'+items.map((x,i)=>'<div class="barrow"><span>'+esc(x[0])+'</span><div class="track"><div class="fill" style="width:'+(x[1]/max*100)+'%;background:'+colors[i%colors.length]+'"></div></div><b style="text-align:right">'+esc(x[2]??x[1])+'</b></div>').join('')+'</div>'}
const colors=['#5187e7','#50b69a','#f0ac52','#8b79e7','#db6e87','#46abcd'],pct=(v,n)=>Math.round(v*100/(n||1));
const adminGroups=[
 ['工作台',{overview:'运营总览'}],
 ['账户与业务',{merchants:'客户账户',usage:'字符统计',products:'套餐与额度',agents:'代理管理'}],
 ['模型与路由',{translation:'模型 / API 管理',monitor:'API 实时监控',routing:'调度策略'}],
 ['财务中心',{finance:'财务总览',orders:'充值与订单',ledger:'订单账本',collections:'收款配置'}],
 ['客服与运维',{support:'客服消息',alerts:'告警中心',operations:'运维与维护',audit:'操作日志'}],
 ['系统管理',{users:'员工与权限',employees:'员工与账号',ports:'聊天账号',notifications:'机器人推送',settings:'系统设置',security:'账号安全'}]
];
navs.admin=adminGroups.flatMap(([,g])=>Object.entries(g).filter(([k])=>!sampleMode||!['security','notifications','employees','ports','collections'].includes(k)).map(([k,v])=>[k,'',v]));
const foldedSections=new Set();
const originalFrame=shell,centerView=view,centerBind=bind,centerRender=render;
let darkMode=false,focusAPI='',monitorTab='topology',beforeAlerts=null;
try{darkMode=localStorage.getItem('ht.center.dark')==='1'}catch{}
const prefs=()=>({slow:500,budget:0,sound:false,quota:true,seen:[],...data.metrics.prefs});
const go=(key,label)=>`<button data-go="${key}">${esc(label)}</button>`;
function jump(key){page=key;location.hash=key;render()}
const currentLines=()=>{
 const map=new Map(data.metrics.lines.map(m=>[m.id,m]));
 return cx().models.map(row=>{
  const stat=map.get(row.id)||{},m={...row,...stat},ms=Number(m.latency??m.avg_latency_ms??0);
  const health=!m.enabled?'停用':!m.configured?'缺密钥':m.cooldown?'故障':ms>=prefs().slow?'延迟':m.ok||m.failed?(m.failed&&!m.ok?'异常':'正常'):'待采样';
  return {...m,ms,health,load:pct(m.active||0,m.max_parallel),rate:m.ok||m.failed?pct(m.ok,m.ok+m.failed)+'%':'—',color:({'正常':'#21a57e','延迟':'#e7a139','异常':'#d86566','故障':'#d86566','缺密钥':'#a278db','待采样':'#6b98f6'})[health]||'#96a3b7'};
 })
};
const total=(rows,k)=>rows.reduce((n,m)=>n+Number(m[k]||0),0);
function notices(){
 const list=[],p=prefs(),day=data.metrics.days.at(-1),push=(id,name,to,detail)=>list.push({id,name,to,detail,seen:p.seen.includes(id)});
 for(const m of currentLines())if(['故障','异常','延迟','缺密钥'].includes(m.health))push([day.date,m.id,m.health,m.lastError].join('/'),m.name+' · '+m.health,'monitor',m.id);
 if(p.quota)for(const m of data.usage.merchants)if(m.recharge_needed)push(day.date+'q'+m.id,m.name+' · 剩余 '+num(m.remaining)+' 字符','usage');
 if(p.budget>0&&day.cost>=p.budget*1e6)push('cost'+day.date,'今日预估 API 成本达到预算','finance');
 for(const o of data.orders)if(o.status==='pending')push('pay'+o.id,'待核对订单 '+short(o.id)+' · '+usd(o.usd_cents),'orders');
 for(const t of data.threads)if(t.status==='open')push('chat'+t.id,'待接待 · '+t.subject,'support',t.id);
 return list.sort((a,b)=>Number(a.seen)-Number(b.seen));
}
render=function(){
 if(data?.me.role==='admin')page=({customers:'merchants',plans:'products',models:'translation',logs:'audit',roles:'users'})[page]||page;
 return centerRender()
};
shell=function(me,nav,title,body){
 const isAdmin=me.role==='admin',ws=!isAdmin&&typeof roleMenus!=='undefined'&&roleMenus[me.role];
 if(!isAdmin&&!ws)return originalFrame(me,nav,title,body);
 const sections=ws||adminGroups;
 const unread=isAdmin?notices().filter(x=>!x.seen):[],group=sections.find(([,g])=>Object.hasOwn(g,page))[0];
 if(isAdmin&&beforeAlerts&&prefs().sound&&unread.some(v=>!beforeAlerts.has(v.id)))beep();
 beforeAlerts=new Set(unread.map(v=>v.id));
 const links=sections.map(([label,items])=>`<details data-fold="${label}" ${!foldedSections.has(label)||label===group?'open':''}><summary>${label}</summary>${nav.filter(([k])=>items[k]).map(([k,,v])=>`<button class="${k===page?'active':''}" data-page="${k}">${icon(({alerts:'notifications',monitor:'usage',routing:'agents',settings:'operations',finance:'coins'})[k]||k)}${v}${ws?roleBadge(k):''}${k==='alerts'&&unread.length?'<em>'+unread.length+'</em>':''}</button>`).join('')}</details>`).join('');
 return `<div class="hub ${ws?'business':''} ${darkMode?'night':''}"><aside class="side"><a class="logo" href="/">${brandMark}</a>${ws?roleSwitcher(me.role):sampleMode?'<a class="demo-entry" href="/work.html?role=merchant">体验五个业务端 →</a>':''}<nav>${links}</nav><footer><span>${esc(me.name)}</span><button id="logout">${sampleMode?'退出演练':'退出'}</button></footer></aside>
 <div class="stage"><header class="cap"><button id="hamb" aria-label="展开或关闭导航">☰</button><span class="crumb">${isAdmin?'管理中心':roles[me.role]}　/　${group}</span><div class="actions"><button id="refresh" title="更新当前页面">↻ 刷新</button><button id="tone">${darkMode?'浅色':'深色'}</button>${ws?roleTools(me.role):`<button data-go="alerts">${icon('notifications')} ${unread.length}</button><a href="${sampleMode?'/console.html':'/admin.html'}">${sampleMode?'登录工作台':'进入演练'}</a>`}</div></header>
 <main class="${ws?'content':''}"><div class="row heading"><div><h1>${esc(title)}</h1><div class="muted">${sampleMode?ws?'跨端演练 · 同一标签内切换角色可联动，刷新重置':'独立演练 · 刷新浏览器重置，不连接业务库':'商业测试库 · '+esc(syncTime)+' 同步'} </div></div>${sampleMode?'<button id="reset-demo">重置演练</button>':`<span class="tag">${esc(roles[me.role])}</span>`}</div>${body}</main></div></div>`
};
function block(title,body,action=''){return `<section class="card"><div class="row panel-title"><h2>${title}</h2>${action}</div>${body}</section>`}
function alertRows(all){
 const list=notices();
 return (all?list:list.slice(0,4)).map(x=>`<div class="row alarm"><button class="link" data-target="${x.to}" data-detail="${esc(x.detail)}"><i class="${x.seen?'read':''}"></i>${esc(x.name)}</button>${x.seen?'<span class="tag">已读</span>':`<button data-ack="${esc(x.id)}">标为已读</button>`}</div>`).join('')||'<p class="muted">暂无待处理事项</p>'
}
function summaryView(fin){
 const days=data.metrics.days,today=days.at(-1),lines=currentLines(),ms=data.usage.merchants,orders=data.orders;
 const costs=groupAPIs(lines).map(g=>[g[0].model,total(g,'cost')]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
 if(costs.length>5)costs.splice(5,costs.length-5,['其他',costs.slice(5).reduce((s,x)=>s+x[1],0)]);
 const pending=orders.filter(o=>o.status==='pending');
 return `<div class="cards">${card('今日测试入账',usd(today.revenue),'已确认 · USD')+card('今日 API 成本','$'+(today.cost/1e6).toFixed(4),'按配置单价估算')+(fin?card('七日测试入账',usd(total(days,'revenue')),'近七个 UTC 自然日')+card('待核对金额',usd(total(pending,'usd_cents')),pending.length+' 笔测试订单'):card('今日翻译字符',num(today.chars),'剩余 '+num(total(ms,'remaining'))+' 字符')+card('可调度 API',lines.filter(m=>m.configured&&m.enabled&&!m.cooldown&&m.load<100).length+' / '+lines.length,groupAPIs(lines).length+' 个模型池'))}</div>
 <div class="grid">${block('七日收支趋势',lineChart(days.map(d=>d.revenue/100),days.map(d=>Number((d.cost/1e6).toFixed(4))),'测试入账','预估成本'),fin?'<button data-export>导出日报</button>':go('finance','财务明细'))}
 ${block('今日模型成本占比',costs.length?donut(costs,'$'+(today.cost/1e6).toFixed(2),'预估成本'):'<div class="empty">暂无可计价的调用</div>',go('monitor','查看 API'))}</div>
 ${fin?block('每日结算 · UTC',table(['日期','测试入账','预估成本','成功字符'],[...days].reverse().map(d=>[esc(d.date),usd(d.revenue),'$'+(d.cost/1e6).toFixed(6),num(d.chars)])),go('orders','充值与订单')):`<div class="grid">${block('商户字符用量',barList([...ms].sort((a,b)=>b.used-a.used).slice(0,5).map(m=>[m.name,m.used,num(m.used)]))||'',go('usage','全部商户'))}${block('待办与告警',alertRows(false),go('alerts','查看全部'))}</div>`}`
}
function changeAPI(id,group=false){
 const m=cx().models.find(x=>x.id===id),list=group?cx().models.filter(x=>x.model===m.model&&x.provider===m.provider):[m];
 const enabled=!list.some(x=>x.enabled);
 dialog((enabled?'启用':'停用')+(group?'整个模型池':' API'),`<p>${esc(group?m.model:m.name)} · 共 ${list.length} 条 API</p><p>${enabled?'仅已配置密钥且未处于冷却期的线路可接收新请求。':'停用后不再分配新请求，已发出的请求继续执行。'}</p>`,()=>api(group?'pool_toggle':'api_toggle',{id,enabled}),'确认'+(enabled?'启用':'停用'))
}
function pixels(rows){
 const boxes=[];
 function divide(items,x,y,w,h){
  if(!items.length)return;
  if(items.length===1){const m=items[0];boxes.push(`<button title="${esc(m.name)} · ${num(m.chars)} 字符" class="rect" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:${m.tint}" data-line="${esc(m.id)}">${esc(m.model)} · #${m.credential_slot}<br>${num(m.chars)}</button>`);return}
  const all=total(items,'chars');let n=1,part=items[0].chars;
  while(n<items.length-1&&part<all/2)part+=items[n++].chars;
  const frac=part/all,horiz=w>h*.54;
  divide(items.slice(0,n),x,y,horiz?w*frac:w,horiz?h:h*frac);
  divide(items.slice(n),x+(horiz?w*frac:0),y+(horiz?0:h*frac),horiz?w*(1-frac):w,horiz?h:h*(1-frac))
 }
 divide(rows,0,0,100,100);return boxes.length?'<div class="tiles">'+boxes.join('')+'</div>':'<div class="empty">今日暂无成功翻译字符</div>'
}
function monitorView(){
 const rows=currentLines(),groups=groupAPIs(rows),m=rows.find(x=>x.id===focusAPI)||rows[0],policy=data.translation;
 if(!m)return block('API 监控','<div class="empty">还没有模型 API。配置后将在这里显示每条线路的真实调用数据。<br><a href="/admin.html#monitor">进入独立演练</a></div>',go('translation','添加模型'));
 focusAPI=m.id;
 const tabs={topology:'路由拓扑',load:'实时负载',tree:'字符消耗',matrix:'状态矩阵',flow:'故障切换'};
 const btn=(v,label)=>`<button class="node ${m.id===v.id?'selected':''}" style="--state:${v.color}" data-line="${esc(v.id)}" title="${esc(v.name)} · ${v.health}" aria-pressed="${m.id===v.id}">${label}</button>`;
 const matrix=monitorTab==='matrix';
 let body='';
 if(monitorTab==='topology'||matrix){
 body=(matrix?'':`<div class="flow">翻译请求 <b>→</b> ${esc(strategies[policy.routingMode]||strategies.balanced)} <b>→</b> ${groups.length} 个模型池</div>`)+groups.map(g=>`<div class="branch"><div><b>${esc(vendors[g[0].provider]||g[0].provider)}</b><small>${esc(g[0].model)} · ${g.length} 条</small></div><div class="nodes ${matrix?'matrix':''}">${g.map(v=>btn(v,matrix?v.credential_slot:`API ${String(v.credential_slot).padStart(2,'0')} <small>${v.health}</small>`)).join('')}</div></div>`).join('')
 }else if(monitorTab==='load'){
 body=groups.map(g=>`<h3>${esc(g[0].model)}</h3>${g.map(v=>btn(v,`<span>${esc(v.name)}</span><span class="track"><i style="width:${Math.min(100,v.load)}%;background:${v.color}"></i></span> ${v.load}% · ${v.ms||'—'} ms · ${v.active||0}/${v.max_parallel}`)).join('')}`).join('')
 }else if(monitorTab==='tree'){
 body='<p class="muted">同色代表同一模型，面积按今日成功字符数分配。点击查看成本。</p>'+pixels(groups.flatMap((g,i)=>g.filter(v=>v.chars>0).map(v=>({...v,tint:colors[i%colors.length]}))))
 }else{
 const lookup=id=>rows.find(x=>x.id===id),link=id=>lookup(id)?btn(lookup(id),esc(lookup(id).name)):'已移除';
 body=`<div class="flow">请求失败 → 同模型重试 → ${policy.fallbackEnabled===false?'停止并返回错误':'可切换备用模型'}</div><p>今日最近切换记录 · UTC 统计</p>${table(['时间','上一条','下一条','结果'],data.metrics.events.map(e=>[esc(date(e.created_at)),link(e.previous),link(e.model_id),e.succeeded===null?'进行中':e.succeeded?'成功':'失败']))}`
 }
 return `<section class="card"><div class="row"><div class="muted">${sampleMode?'模拟数据 · 可手动发起测试请求':'每 8 秒检查一次 · '+esc(date(data.metrics.at))} · 今日 UTC</div>${go('translation','管理 API')}</div>
 <div class="tabs">${Object.entries(tabs).map(([k,v])=>`<button data-monitor="${k}" aria-pressed="${monitorTab===k}">${v}</button>`).join('')}</div>
 <div class="inspect"><div class="visual ${monitorTab}"><div class="signals">${[...new Map(rows.map(v=>[v.health,v.color]))].map(([n,c])=>`<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>${body}</div>
 <section class="facts"><div class="row"><h2>${esc(m.name)}</h2><b style="color:${m.color}">${m.health}</b></div><small>${esc(m.model)} · 密钥槽位 #${m.credential_slot}</small>
 ${Object.entries({'平均响应':m.ms?m.ms+' ms':'暂无样本','并发 / 上限':(m.active||0)+' / '+m.max_parallel,'最近一分钟':num(m.rpm)+' 次','成功 / 失败':num(m.ok)+' / '+num(m.failed),'尝试成功率':m.rate,'成功字符':num(m.chars),'估算成本':Number(m.price_per_million_chars)?'$'+((m.cost||0)/1e6).toFixed(6):'未设置单价','供应商剩余额度':'未同步','上次失败':date(m.lastError)}).map(([k,v])=>`<div class="row"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}
 <div class="actions"><button class="primary" id="api-edit">编辑 API</button><button id="api-toggle">${m.enabled?'停用':'启用'}</button><button id="api-clone">增设同模型 API</button></div>
 ${sampleMode?`<div class="actions demo"><small>海风贸易 · 成功一次扣 120 演练字符</small><button data-trial="run">模拟请求</button><button data-trial="fail">模拟本条故障</button><button data-trial="pool">整池故障</button><button data-trial="clear">恢复故障</button></div>`:''}</section></div></section>`
}
const filters=()=>'<div class="actions tools"><input type="search" id="find-row" placeholder="搜索当前列表" aria-label="搜索当前列表"><button data-export>导出 CSV</button></div>';
function settingsView(){
 const p=prefs();return block('告警偏好 · 当前管理员',`<form id="prefs-form"><div class="split"><div><label>平均响应延迟阈值（毫秒）</label><input type="number" min="50" max="60000" name="slow" value="${p.slow}" required></div><div><label>每日成本提醒（美元，0 关闭）</label><input type="number" min="0" step=".01" max="1000000" name="budget" value="${p.budget}" required></div></div>
 <label><input name="quota" type="checkbox" ${p.quota?'checked':''}> 显示商户低额度告警</label><label><input type="checkbox" name="sound" ${p.sound?'checked':''}> 新告警声音提醒</label><div class="actions"><button class="primary">保存设置</button><button id="listen" type="button">试听并激活声音</button></div></form>`)+block('业务设置',`<div class="actions">${go('routing','语言和调度策略')}${go('usage','额度与用量上限')}${sampleMode?'<a href="/console.html#notifications">登录后配置推送草稿</a>':go('notifications','Telegram / WhatsApp 推送')}</div>`)
}
view=function(){
 if(data.me.role!=='admin')return centerView();
 switch(page){
 case 'overview':case 'finance':return summaryView(page==='finance');
 case 'monitor':return monitorView();
 case 'routing':return translationView();
 case 'settings':return settingsView();
 case 'alerts':return block('告警与待办',alertRows(true),'<div class="actions">'+go('settings','通知设置')+'<button data-ack="all">全部标为已读</button></div>');
 case 'merchants':return filters()+block('商户列表',table(['商户','所属代理','测试余额','剩余字符','状态','操作'],data.merchants.map(m=>[esc(m.name),esc(data.agents.find(a=>a.id===m.agent_id)?.name||'直属'),usd(m.balance_cents),num(m.characters),status(m.enabled?'active':'disabled'),`<button data-profile="${m.id}">详情</button> <button data-create="${m.id}">加购字符</button>`])), '<button class="primary" id="add-merchant">新增商户</button>');
 case 'orders':return filters()+block('充值与订单',orderTable(data.orders),'<button class="primary" data-create="">新增测试订单</button>');
 case 'users':return filters()+centerView().replace('id="add-user">创建登录账号',sampleMode?'id="mock-user">添加演练账号':'id="add-user">创建登录账号');
 case 'usage':return filters()+centerView().replace('8秒自动检查更新',sampleMode?'演练用量随操作更新':'8秒自动检查更新').replace('统计来自服务端已结算请求',sampleMode?'当前为演练数据':'统计来自服务端已结算请求');
 case 'audit':case 'ledger':case 'operations':case 'agents':return filters()+centerView();
 case 'support':return (sampleMode?'<div class="actions tools"><button id="incoming">模拟商户咨询</button></div>':'')+centerView();
 default:return centerView()
 }
};
function downloadRows(){
 const rows=[...document.querySelectorAll('.stage table tr')].filter(r=>!r.hidden).map(r=>[...r.children].filter(c=>!c.querySelector('button')&&c.textContent!=='操作').map(c=>{
  let t=c.textContent.trim();if(/^[=+@-]/.test(t))t="'"+t;
  return '"'+t.replaceAll('"','""')+'"'
 }).join(','));
 if(rows.length<2)return toast('暂无可导出的记录');
 const a=document.createElement('a');a.download='haituo-'+page+'.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function orderDialog(merchant='',product=''){
 if(merchant&&!data.merchants.some(m=>m.id===merchant&&m.enabled))return toast('该商户已停用');
 const ms=data.merchants.filter(m=>m.enabled),plans=data.plans.filter(p=>!merchant||p.kind==='characters');
 if(!ms.length||!plans.length)return toast(!ms.length?'请先新增可用商户':'请先在套餐与额度中新增字符包');
 const key=crypto.randomUUID();
 dialog('新增测试订单',`<label>商户</label><select name="merchant_id" required>${ms.map(m=>`<option value="${m.id}" ${m.id===merchant?'selected':''}>${esc(m.name)}</option>`).join('')}</select><label>商品 · 入账时发放字符</label><select name="product_id" required>${plans.map(p=>`<option value="${p.id}" ${p.id===product?'selected':''}>${esc(p.name)} · ${usd(p.price_cents)} · ${num(p.characters)} 字符</option>`).join('')}</select>${methodField()}<p>需在充值与订单中确认测试入账，不收取真实资金。</p>`,async v=>{await api('admin_order',{...v,request_key:key});page='orders';history.replaceState(null,'','#orders')},'创建待核对订单')
}
async function enableTone(){
 const C=window.AudioContext||window.webkitAudioContext;
 if(!C)return toast('当前设备不支持音效');
 audio||=new C();await audio.resume();soundEnabled=true
}
bind=function(){
 centerBind();if(data.me.role!=='admin'&&!$('.business'))return;
 const on=(sel,fn)=>document.querySelectorAll(sel).forEach(b=>b.onclick=e=>fn(b.dataset,b,e));
 document.querySelectorAll('[data-fold]').forEach(el=>el.ontoggle=()=>{if(el.isConnected)el.open?foldedSections.delete(el.dataset.fold):foldedSections.add(el.dataset.fold)});
 on('#hamb',()=>$('.hub').classList.toggle('expanded'));
 on('#tone',()=>{darkMode=!darkMode;try{localStorage.setItem('ht.center.dark',darkMode?'1':'0')}catch{}$('.hub').classList.toggle('night',darkMode);$('#tone').textContent=darkMode?'浅色':'深色'});
 on('#reset-demo',()=>location.reload());
 if(data.me.role!=='admin')return;
 on('[data-target]',d=>{if(d.target==='support')thread=d.detail;if(d.target==='monitor')focusAPI=d.detail;jump(d.target)});
 on('[data-ack]',d=>run(()=>api('admin_prefs',{...prefs(),seen:[...new Set([...prefs().seen,...(d.ack==='all'?notices().map(v=>v.id):[d.ack])])].slice(-260)})));
 on('[data-monitor]',d=>{monitorTab=d.monitor;render()});on('[data-line]',d=>{focusAPI=d.line;render()});
 const chosen=()=>cx().models.find(m=>m.id===focusAPI);
 on('#api-toggle',()=>changeAPI(focusAPI));on('#api-edit',()=>poolModelDialog(chosen()));on('#api-clone',()=>poolModelDialog(chosen(),true));
 on('[data-trial]',d=>window.sendTrial(d.trial,focusAPI));
 on('[data-export]',downloadRows);
 if($('#find-row'))$('#find-row').oninput=e=>{
  const term=e.target.value.trim().toLowerCase();
  document.querySelectorAll('.stage table tbody tr').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(term))
 };
 on('[data-profile]',d=>{
  const m=data.merchants.find(x=>x.id===d.profile),u=data.usage.merchants.find(x=>x.id===m.id);
  dialog('商户详情 · '+m.name,`<p>已使用 ${num(u?.used)} 字符，剩余 ${num(m.characters)} 字符</p><p>关联账号 · ${data.users.filter(v=>v.merchant_id===m.id).map(v=>esc(v.name)).join('、')||'无'}</p><h3>近期订单</h3>${table(['订单','金额','状态'],data.orders.filter(o=>o.merchant_id===m.id).slice(0,5).map(o=>[esc(short(o.id)),usd(o.usd_cents),status(o.status)]))}`,async()=>{},'关闭')
 });
 on('[data-create]',d=>orderDialog(d.create));
 if(page==='products')document.querySelectorAll('.stage .tile').forEach((el,i)=>{
  const p=data.plans[i];
  el.insertAdjacentHTML('beforeend','<div class="actions"><button class="edit-plan">修改</button><button class="sell">创建订单</button></div>');
  el.querySelector('.sell').onclick=()=>orderDialog('',p.id);
  el.querySelector('.edit-plan').onclick=()=>dialog('修改商品',`<label>名称</label><input name="name" required maxlength="100" value="${esc(p.name)}"><label>美元价格</label><input name="price" type="number" min=".01" max="100000" step=".01" required value="${p.price_cents/100}"><label>字符额度</label><input name="characters" type="number" min="0" max="1000000000" required value="${p.characters}"><label>有效天数</label><input name="days" type="number" min="1" max="3650" required value="${p.days}"><p>只影响后续订单。</p>`,v=>api('plan_edit',{id:p.id,name:v.name,price_cents:Math.round(v.price*100),days:+v.days,characters:+v.characters}))
 });
 on('#listen',async()=>{await enableTone();beep();soundEnabled=prefs().sound});
 if($('#prefs-form'))$('#prefs-form').onsubmit=async e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(e.target));
  if(v.sound)await enableTone();soundEnabled=!!v.sound;
  await run(()=>api('admin_prefs',{...prefs(),slow:+v.slow,budget:+v.budget,sound:!!v.sound,quota:!!v.quota}))
 };
 on('#mock-user',()=>dialog('添加演练账号',`<label>姓名</label><input name="name" required maxlength="50"><label>角色</label><select name="role">${Object.entries(roles).filter(([k])=>!['staff','agent'].includes(k)).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><label>商户角色请选择绑定商户</label><select name="merchant_id">${options(data.merchants)}</select>`,v=>api('user_create',v)));
 on('#incoming',()=>dialog('模拟商户发来消息',`<label>商户</label><select name="merchant_id" required>${options(data.merchants)}</select><label>问题</label><textarea name="body" required>你好，如何添加新员工？</textarea>`,v=>api('incoming',v)));
};
