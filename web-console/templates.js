'use strict';
function setupTemplates(){
 const names={a:'云帆',b:'夜航',c:'青岚',d:'星图'};
 const themes=Object.keys(names);
 const query=new URL(location.href).searchParams.get('theme');
 let theme=themes.includes(query)?query:'a';
 if(!location.hash)page='monitor';
 const priorView=view,priorRender=render;
 view=function(){return page==='monitor'?'<div id="simulation"></div>':priorView()};
 function setTheme(k){
  theme=k;
  document.body.dataset.theme=k;
  const host=$('#simulation');if(host)host.dataset.variant=k;
  document.querySelectorAll('[data-switch]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.switch===k)));
  document.title=names[k]+' · '+(navs.admin.find(([id])=>id===page)?.[2]||'管理模板')+' · 海拓示例';
 }
 const strip=document.createElement('div');
 strip.className='template-picker';
 strip.innerHTML='<div class="picker-intro"><strong>管理模板</strong><span>模拟预览</span></div><div class="variants" role="group" aria-label="切换管理模板">'+themes.map((k,i)=>`<button data-switch="${k}"><i></i><strong>${k.toUpperCase()} · ${names[k]}</strong><span>${['路由拓扑','夜间监控','故障排查','用量成本'][i]}</span></button>`).join('')+'</div><a href="console.html">登录工作台</a>';
 document.body.prepend(strip);
 strip.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const url=new URL(location.href);url.searchParams.set('theme',b.dataset.switch);url.hash=page;
  history.replaceState(null,'',url);setTheme(b.dataset.switch);window.scrollTo(0,0);
 });
 render=function(){
  priorRender();
  document.body.dataset.screen=page;
  if(page==='monitor'){
   $('.heading').remove();
   mountDemo($('#simulation'));
   $('.top').querySelector('.demo-link').href='console.html#translation';
  }
  setTheme(theme);
 };
}
