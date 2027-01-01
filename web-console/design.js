'use strict';
const strokes={
 notifications:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1',
 overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 usage:'M3 3v18h18M8 16v-4m5 4V6m5 10V9',
 merchants:'M4 10v11h16V10M2 10l2-7h16l2 7q-2 4-5 0-2 4-5 0-3 4-5 0-3 4-5 0M9 21v-6h6v6',
 agents:'M9 3h6v5H9zM2 16h7v5H2zM15 16h7v5h-7zM12 8v4m-7 4v-4h14v4',
 users:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a7 7 0 0 1 14 0m0-17q7 4 0 8m1 3q5 1 5 6',
 employees:'M5 4h14v17H5zM10 2h4v4h-4zM9 17h6M14 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 ports:'M3 4h18v13H3zM8 21h8m-4 0v-4M7 9h10M7 12h5',
 orders:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 5h4',
 products:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7 5l9 5',
 collections:'M2 5h20v14H2zM2 10h20M6 15h4',
 support:'M3 14v-3a9 9 0 0 1 18 0v6q0 4-8 4m-10-10h4v7H3zM21 11h-4v7h4z',
 security:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6',
 audit:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
 operations:'M2 12h5l3-9 4 18 3-9h5',
 translation:'M2 9h6v6H2zM16 3h6v6h-6zM16 15h6v6h-6zM8 12h4V6h4m-4 6v6h4',
 chat:'M3 4h18v13H9l-6 4zM7 9h10m-10 4h5',
 invitations:'M14 6l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0m-1 3-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0',
 refresh:'M20 10a8 8 0 1 0-1 6M20 4v6h-6',plus:'M5 12h14M12 5v14',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 coins:'M3 6h17v14H3zM3 6l14-4v4m4 5h-7v5h7z',
 language:'M2 5h12M8 2v3M4 8q2 6 8 8M12 5Q10 14 3 17M13 21l4-11 4 11m-6-4h4'
};
const icon=k=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${strokes[k]||strokes.coins}"/></svg>`;
const brandMark='<img src="mark.svg" width="35" height="35" alt="">海拓 <b>HAITUO</b>';
const sampleMode=document.documentElement?.hasAttribute('data-sample')||false;
function sidebar(nav,active,unreadCount){
 const groups=[['工作空间','overview','monitor','usage','translation','chat','support'],['组织管理','merchants','agents','users','employees','ports','invitations'],['交易与结算','products','orders','collections','ledger','commissions'],['系统','notifications','operations','audit','security']];
 return groups.map(([name,...items])=>{
  const links=items.map(k=>nav.find(x=>x[0]===k)).filter(Boolean);
  return links.length?`<div class="nav-title">${name}</div>`+links.map(([p,,label])=>`<button data-page="${p}" ${p===active?'aria-current="page" class="active"':''}>${icon(p==='monitor'?'operations':p)}${label}${p==='support'&&unreadCount?'<i>'+num(unreadCount)+'</i>':''}</button>`).join(''):'';
 }).join('');
}
function shell(me,nav,title,body){
 const unreadCount=(data.inbox?.counts||[]).reduce((n,x)=>n+Number(x.unread),0);
 return `<div class="shell"><aside class="side"><a class="brand" href="/">${brandMark}</a>
 <nav>${sidebar(nav,page,unreadCount)}</nav><footer>${icon('security')} ${sampleMode?'示例预览 · 只读':'商业版 · 测试环境'}</footer></aside>
 <main class="main"><header class="top"><div class="crumb">${esc(roles[me.role])} <span>/</span> <b>${esc(title)}</b></div>
 <div class="right">${sampleMode?'<a class="demo-link" href="console.html#'+page+'">登录真实工作台</a>':'<span class="sync">测试环境</span>'}
 <span class="avatar">${esc(me.name.slice(0,1))}</span><span class="name">${esc(me.name)}</span><button id="logout">${sampleMode?'离开预览':'退出'}</button></div></header>
 <div class="content"><div class="heading"><div><h1>${esc(title)}</h1><div class="muted">${sampleMode?'以下为示例数据，仅供体验界面，不连接业务库。':('最近同步 '+esc(syncTime)+'　·　测试环境不涉及真实收付款')}</div></div>
 <button id="refresh">${icon('refresh')}${sampleMode?'重置预览':'刷新数据'}</button></div><section id="view">${body}</section></div></main></div>`
}
function overviewPage(){
 const role=data.me.role, admin=role==='admin', c=data.client||{}, u=data.usage?.merchants||[];
 const sum=k=>u.reduce((s,r)=>s+Number(r[k]||0),0);
 const ms=c.models||[], pending=data.orders.filter(o=>o.status==='pending').length;
 const total=data.orders.reduce((n,o)=>n+(o.status==='credited'?Number(o.usd_cents):0),0);
 const open=data.threads.filter(t=>t.status==='open').length;
 const unreadCount=(data.inbox?.counts||[]).reduce((n,x)=>n+Number(x.unread),0);
 const people=['merchants','商户数量',num(data.merchants.length),'当前可见商户'];
 const money=['coins','测试入账',usd(total),'当前订单 · USD'];
 const chats=['support','待接待会话',open,'等待人工回复'];
 const remaining=['language','剩余字符',num(sum('remaining')),'已扣除预占用量'];
 const usage=['usage','今日翻译字符',num(sum('today_used')),'按 UTC 日期统计'];
 const orders=['orders','待确认订单',pending,'待财务处理'];
 const stats={
 admin:[people,usage,money,chats],
 merchant:[['coins','账户余额',usd(data.merchants[0]?.balance_cents),'美元 · 测试资金'],remaining,usage,orders],
 finance:[money,orders,usage,remaining],
 support:[chats,['chat','未读消息',unreadCount,'所有会话'],['support','接待中',data.threads.filter(t=>t.status==='active').length,'正在处理'],['audit','已结束',data.threads.filter(t=>t.status==='closed').length,'已关闭会话']],
 agent:[people,['agents','可见代理',data.agents.length,'当前代理范围'],orders,['coins','应计佣金',usd(data.commissions.reduce((n,a)=>n+Number(a.usd_cents),0)),'测试金额']],
 staff:[['ports','聊天账号',c.ports?.length||0,'不限制平台数量'],['usage','我的已用字符',num(c.charUsed),'累计成功翻译'],['language','我的字符上限',num(c.charLimit),'由商户分配'],['coins','商户可用字符',num(c.characters),'共享总额度']],
 ops:[['operations','维护任务',data.operations.length,'当前任务'],['audit','审计记录',data.audit.length,'当前可见记录']]
 }[role];
 const shortcuts={admin:['translation','merchants','users','usage','orders','support'],merchant:['employees','chat','products','support'],staff:['chat','security'],finance:['orders','collections','ledger','usage'],agent:['invitations','merchants','commissions','orders'],ops:['operations','audit'],support:['support','security']}[role];
 const links=shortcuts.map(p=>`<button data-go="${p}">${icon(p)}${navs[role].find(x=>x[0]===p)[2]}</button>`).join('');
 const recent=`<article class="card"><div class="row"><h2>最近订单</h2><button class="flat" data-go="orders">查看全部</button></div>${table(['商户','项目','金额 · USD','状态'],data.orders.slice(0,6).map(o=>[merchantName(o.merchant_id),esc(o.product_name||'余额充值'),usd(o.usd_cents),status(o.status)]))}</article>`;
 let lead=recent;
 if(role==='support')lead=chatView();
 if(role==='ops')lead='<article class="card"><h2>维护记录</h2>'+table(['任务','状态'],data.operations.map(o=>[esc(o.title),status(o.status)]))+'</article>';
 if(role==='staff')lead='<article class="card"><h2>聊天与翻译</h2><p>按会话选择语言，使用商户授权的模型和字符额度。</p><button data-go="chat">打开翻译工作台</button></article>';
 return `<div class="cards">${stats.map(([k,l,v,n])=>`<article class="card metric"><div class="metric-head"><i>${icon(k)}</i>${l}</div><div class="value">${v}</div><div class="muted">${n}</div></article>`).join('')}</div>
 <div class="overview-grid ${role==='support'?'support-home':''}"><div class="stack">${admin?`<article class="route-cta"><h2>模型路由</h2><p>${logicalModels().length} 个模型　/　${ms.length} 条 API　/　${ms.filter(m=>m.enabled&&m.configured).length} 条已启用且有密钥</p><button data-go="${sampleMode?'monitor':'translation'}">${sampleMode?'查看路由监控':'管理路由'}</button></article>`:''}${lead}</div>
 <div class="stack"><article class="card"><h2>常用操作</h2><div class="quick">${links}</div></article>
 ${['admin','merchant','finance'].includes(role)?`<article class="card"><div class="row"><h2>字符用量</h2><button class="flat" data-go="usage">查看明细</button></div><div class="quota"><div><b>${num(sum('used'))}</b>累计使用</div><div><b>${num(sum('remaining'))}</b>剩余可用</div></div><div class="progress"><i style="width:${100*sum('used')/Math.max(1,sum('used')+sum('remaining')+sum('reserved'))}%"></i></div><span class="muted">处理中预占　${num(sum('reserved'))} 字符</span></article>`:''}</div></div>`;
}
