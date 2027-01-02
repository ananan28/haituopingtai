'use strict';
const identity='<img width="38" height="38" src="mark.svg" alt="">海拓 <strong>HAITUO</strong>';
const examples=[
 ['WhatsApp','Amelia','英语','Could you send the revised quote today?','今天能发我修改后的报价吗？','好的，下午发给你。','Sure, I’ll send it this afternoon.','AM'],
 ['Telegram','Mateo','西班牙语','¿Cuándo sale el próximo envío?','下一批货什么时候发出？','我们周五发货。','Enviamos el viernes.','MA'],
 ['Signal','Yuki','日语','サンプルの色を選べますか？','可以选择样品的颜色吗？','可以，我把色卡发给你。','はい、色見本をお送りします。','YU']
];
function masthead(active){return `<header class="mast"><div class="bound"><a class="word" href="#home">${identity}</a><nav><a href="#home" ${active==='home'?'aria-current="page"':''}>首页</a><a href="#workspace">产品体验</a><a href="#teams">团队管理</a><a href="#download" ${active==='download'?'aria-current="page"':''}>下载中心</a></nav><a class="sign" href="/console.html">登录工作台</a></div></header>`}
function sample(i){
 const [channel,name,language,incoming,zh,reply,outgoing,initials]=examples[i];
 return `<div class="talkhead"><span class="portrait c${i}">${initials}</span><b>${name}</b><span>${channel}</span><small>会话示例</small></div>
 <div class="dialogue"><div>${incoming}<p>${zh}</p></div><div>${reply}<p>${outgoing}</p></div></div>
 <div class="language"><span>自动检测 · ${language}</span><b>⇄</b> 简体中文</div>`
}
function siteFoot(){return `<footer class="seafoot"><div class="bound"><a class="word" href="#home">${identity}</a><span>商业版 · 测试预览</span><a href="/work.html?role=merchant">五端演练</a><a href="/admin.html#overview">体验管理后台</a><a href="/preview.html#monitor">管理模板</a><a href="#admin/overview">原型评审</a><a href="/console.html">工作台登录</a></div></footer>`}
function showcase(){return masthead('home')+`<main class="show">
 <section class="sea"><div class="bound"><div class="pitch"><h1>跨越语言<br>让对话自然发生</h1>
 <p>在一个桌面工作台里管理多平台会话。<br>原文与译文相伴，随时用客户熟悉的语言回复。</p>
 <div><a class="solid" href="#download"><svg viewBox="0 0 24 24" width="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>获取桌面版</a><a href="#workspace">体验多语对话</a></div></div></div></section>
 <section class="bound product" id="workspace"><div><h2>换个平台，<br>对话依然顺手</h2><p>切换渠道，看看同一套工作台怎样处理不同语言的询价、物流和样品沟通。</p>
 <div class="choices">${examples.map(([channel],i)=>`<button data-example="${i}" aria-pressed="${!i}">${channel}</button>`).join('')}</div>
 <small>示例仅演示对话效果，实际渠道仍在测试中。</small></div>
 <article id="sample" aria-live="polite">${sample(0)}</article></section>
 <section class="teams" id="teams"><div class="bound"><h2>团队管好预算，员工选对语言</h2><div class="benefits">
 ${[['M4 5h16v12H4zM8 21h8M12 17v4','聊天账号不限量','按翻译字符计量，增加聊天账号、切换平台都不另外计费。'],['M3 5h10M8 3v2M5 8q2 6 7 7M12 5Q10 14 3 17M13 21l4-11 4 11m-6-4h4','每段会话独立设置','员工可按聊天账号或当前会话选择语言。已有译文从本机缓存读取。'],['M3 3v18h18M8 15v-4m5 4V6m5 9V9','用量随时可查','商户统一分配员工额度和模型权限，查看已用与剩余字符，按需加购字符包。']].map(([d,t,p])=>`<article><svg viewBox="0 0 24 24" width="32" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg><h3>${t}</h3><p>${p}</p></article>`).join('')}</div></div></section>
 <section class="bound endcap"><h2>开始你的第一场跨语对话</h2><a class="solid" href="#download">查看桌面版本</a></section></main>`+siteFoot()}
function setupShowcase(hash){
 const isHome=!!$('.show'),isDownload=!!$('.download-head');
 document.body.classList.toggle('market',isHome||isDownload);
 document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('[data-example]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  $('#sample').innerHTML=sample(Number(b.dataset.example));
 });
 if(isHome&&['workspace','teams'].includes(hash))requestAnimationFrame(()=>document.getElementById(hash)?.scrollIntoView());
}
