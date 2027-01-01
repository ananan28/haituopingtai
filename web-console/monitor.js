'use strict';
// Isolated local simulation adapted from the supplied Haituo dashboard.
// Only mounted by the read-only preview, with no production credentials or requests.
function mountDemo(host){
 const shadow=host.attachShadow({mode:'open'});
 shadow.innerHTML='<link rel="stylesheet" href="monitor.css">'+"<div id=\"ht-live\"><div class=\"main\">\n <div class=\"heading\"><div><h1>路由监控</h1><p class=\"sub\"><span id=\"hl-clock\">00:00:00</span> 更新 · 每 1.5 秒模拟刷新</p></div><div class=\"toolbar\"><span class=\"live-pill\" id=\"hl-live\"><span class=\"dot\"></span><span id=\"hl-live-label\">实时模拟</span></span><button class=\"control\" id=\"hl-pause\" type=\"button\">暂停演示</button><button class=\"control\" id=\"hl-reset\" type=\"button\">恢复线路</button><button class=\"control danger\" id=\"hl-fail-api\" type=\"button\">模拟 API 故障</button><button class=\"control primary\" id=\"hl-fail-model\" type=\"button\">模拟整组故障</button></div></div>\n <div class=\"kpis\">\n  <div class=\"metric\"><div class=\"label\">转发请求</div><div class=\"value\" id=\"hl-total\">—</div><div class=\"note\" id=\"hl-incoming\">—</div><svg class=\"spark\" viewBox=\"0 0 75 22\" aria-hidden=\"true\"><polyline id=\"hl-spark\" points=\"0,15 10,10 20,14 30,5 40,12 50,4 60,7 75,2\"/></svg></div>\n  <div class=\"metric\"><div class=\"label\">在线 API / 总数</div><div class=\"value\" id=\"hl-online\">—</div><div class=\"note\" id=\"hl-health-note\">—</div></div>\n  <div class=\"metric\"><div class=\"label\">今日字符消耗</div><div class=\"value\" id=\"hl-chars\">—</div><div class=\"note\" id=\"hl-chars-note\">—</div></div>\n  <div class=\"metric\"><div class=\"label\">今日 API 成本</div><div class=\"value\" id=\"hl-cost\">—</div><div class=\"note\">USD · 模拟供应商费率</div></div>\n </div>\n <section class=\"panel topology\">\n  <div class=\"panel-head\"><div><h2><span data-symbol=\"network\"></span>实时线路拓扑</h2><p class=\"sub\">智能路由 → 模型池 → 独立 API · 单位：请求/秒</p></div><div class=\"legend\"><span><i class=\"dot ok\"></i>正常</span><span><i class=\"dot warn\"></i>延迟</span><span><i class=\"dot down\"></i>故障</span><span><i class=\"dot takeover\"></i>接管流量</span></div></div>\n  <div class=\"network\"><div class=\"gateway-wrap\"><div class=\"gateway\"><span data-symbol=\"git-branch\"></span><b>智能调度</b><span class=\"g-rate\" id=\"hl-gateway\">—</span>请求/秒</div></div><div class=\"pools\" id=\"hl-pools\"></div></div>\n  <div class=\"network-foot\"><b id=\"pick\"></b><span class=\"route-note\" id=\"hl-route-note\"></span><span>选中线路可查看流量、延迟与成本</span></div><div class=\"transfer-list\" id=\"hl-transfers\"></div>\n </section>\n <div class=\"split\">\n  <section class=\"panel\"><div class=\"panel-head\"><div><h2><span data-symbol=\"chart-no-axes-column\"></span>实时 API 负载</h2><p class=\"sub\">高负载与选中线路 · 请求量 / 容量</p></div></div><div id=\"hl-load\"></div></section>\n  <section class=\"panel\"><div class=\"panel-head\"><div><h2><span data-symbol=\"chart-pie\"></span>字符消耗分布</h2><p class=\"sub\">颜色代表模型，面积代表字符用量</p></div></div><div class=\"treemap\" id=\"hl-tree\"></div></section>\n </div>\n <div class=\"split\">\n  <section class=\"panel\"><div class=\"panel-head\"><div><h2><span data-symbol=\"monitor-check\"></span>API 健康矩阵</h2><p class=\"sub\">点击线路或色块查看明细</p></div></div><div class=\"health-grid\" id=\"hl-matrix\"></div><div class=\"detail-box\"><div class=\"detail-title\"><span id=\"hl-detail-title\">—</span><span id=\"hl-detail-state\">—</span></div><div class=\"detail-values\"><div><small>实时流量</small><strong id=\"hl-detail-qps\">—</strong></div><div><small>响应时间</small><strong id=\"hl-detail-ms\">—</strong></div><div><small>当前负载</small><strong id=\"hl-detail-load\">—</strong></div><div><small>今日字符</small><strong id=\"hl-detail-chars\">—</strong></div><div><small>今日成本</small><strong id=\"hl-detail-cost\">—</strong></div><div><small>接管流量</small><strong id=\"hl-detail-extra\">—</strong></div></div></div></section>\n  <section class=\"panel\"><div class=\"panel-head\"><div><h2><span data-symbol=\"git-merge\"></span>自动故障切换与事件</h2><p class=\"sub\">同模型优先，整组故障时跨模型切换</p></div></div><div class=\"fail-flow\" id=\"hl-flow\"></div><div class=\"events\" id=\"hl-events\" aria-live=\"polite\"></div></section>\n </div>\n <div class=\"footnote\">演示环境 · 数据、线路故障和费用均为模拟，非真实 API 调用</div>\n</div>\n</div>";
 const css=shadow.querySelector('link');
 const show=()=>host.dataset.ready='true';
 if(css.sheet)show();else{css.onload=show;css.onerror=show;}
 const symbols={'git-branch':'translation','network':'agents','monitor-check':'operations','git-merge':'translation','chart-no-axes-column':'usage','chart-pie':'coins'};
 shadow.querySelectorAll('[data-symbol]').forEach(n=>n.innerHTML=icon(symbols[n.dataset.symbol]));
 
(()=>{
const root=shadow.getElementById('ht-live');
const q=id=>root.querySelector('#'+id);
const mData=[
 {name:'Google',color:'#417bdb',cap:[110,100,83,100,72,92],start:[61,53,35,78,20,42],chars:[610000,430000,380000,690000,160000,270000],rate:8},
 {name:'DeepSeek',color:'#208d79',cap:[92,75,100,60,75],start:[62,39,75,28,41],chars:[510000,210000,400000,80000,300000],rate:1.4},
 {name:'OpenAI',color:'#8867cb',cap:[78,78,100,72],start:[47,34,81,39],chars:[420000,170000,370000,210000],rate:3.5},
 {name:'Gemini',color:'#b37a31',cap:[85,80,80,75,90],start:[40,54,21,34,49],chars:[270000,310000,95000,190000,230000],rate:1.8},
 {name:'DeepL',color:'#bf6090',cap:[75,72,85,65],start:[36,25,67,16],chars:[185000,140000,260000,80000],rate:15}
];
const all=[];
mData.forEach((m,i)=>{m.apis=m.cap.map((cap,j)=>{const a={id:i+'-'+j,model:m.name,m,idx:j+1,cap,base:m.start[j],want:m.start[j],qps:0,extra:0,load:0,ms:0,chars:m.chars[j],status:'ok',slow:(i===0&&j===3)||(i===2&&j===2),seed: i*7+j*3.1};all.push(a);return a;});});
const fmt=n=>Math.round(n).toLocaleString('en-US');
const n2=n=>String(n).padStart(2,'0');
const keyName=a=>a.model+' API '+n2(a.idx);
const money=n=>'$'+n.toFixed(2);
const chars=a=>a.chars;
const sum=(arr,f)=>arr.reduce((s,x)=>s+f(x),0);
const clock=()=>new Date().toLocaleTimeString('zh-CN',{hour12:false});
let selected=all[0].id, step=0, paused=false, failed=new Set(), manual=false, log=[], lastEvent=null, recent=[], lastPlan='', autoIndex=0;
const states={ok:'正常',warn:'延迟',down:'故障'};
const record=(type, msg)=>{log.unshift({time:clock().slice(3),type,msg});log=log.slice(0,4);paintEvents();};
function paintEvents(){q('hl-events').innerHTML=log.map(e=>'<div class="event"><span class="event-time">'+e.time+'</span><span class="dot '+e.type+'"></span><span>'+e.msg+'</span></div>').join('');}
const endpoint=a=>'<div class="endpoint ok" id="hl-ep-'+a.id+'"><span class="wire" aria-hidden="true"></span><button type="button" class="key" data-api="'+a.id+'"><div class="key-title">API '+n2(a.idx)+' <span class="dot"></span></div><div class="key-rate"><span id="hl-q-'+a.id+'">0</span><small> /s</small></div><div class="key-lat" id="hl-lat-'+a.id+'">—</div><div class="key-track"><span id="hl-bar-'+a.id+'" style="width:0%"></span></div></button></div>';
q('hl-pools').innerHTML=mData.map(m=>'<div class="pool" id="hl-pool-'+m.apis[0].id+'" style="--pool:'+m.color+'"><div class="pool-name"><b>'+m.name+'</b><small>'+m.apis.length+' 条 API</small><span class="pool-rate" id="hl-model-'+m.apis[0].id+'">—</span></div><div class="keys">'+m.apis.map(endpoint).join('')+'</div></div>').join('');
q('hl-matrix').innerHTML=mData.map(m=>'<div class="health-row"><span class="health-name">'+m.name+'</span><div class="health-keys">'+m.apis.map(a=>'<button type="button" class="health-chip ok" id="hl-health-'+a.id+'" data-api="'+a.id+'">'+n2(a.idx)+'</button>').join('')+'</div></div>').join('');
q('hl-load').innerHTML=Array.from({length:6},(_,i)=>'<button type="button" class="load-row" id="hl-load-row-'+i+'"><span class="load-name" id="hl-load-name-'+i+'"></span><div class="load-track"><div class="load-fill" id="hl-load-fill-'+i+'"></div></div><span class="load-value" id="hl-load-pct-'+i+'"></span></button>').join('');
const treeRow=ms=>'<div class="tree-row">'+ms.map(m=>'<div class="tree-model" id="hl-tree-model-'+m.apis[0].id+'" style="--pool:'+m.color+';--weight:'+sum(m.apis,chars)+'"><div class="tree-label"><span>'+m.name+'</span><span id="hl-tree-pct-'+m.apis[0].id+'">—</span></div><div class="tree-keys">'+m.apis.map(a=>'<button type="button" class="tree-key" id="hl-tk-'+a.id+'" data-api="'+a.id+'" style="--weight:'+a.chars+'" aria-label="'+keyName(a)+' 字符消耗">'+n2(a.idx)+'</button>').join('')+'</div></div>').join('')+'</div>';
q('hl-tree').innerHTML=treeRow(mData.slice(0,2))+treeRow(mData.slice(2));
const getSelected=()=>all.find(a=>a.id===selected)||all[0];
function setFault(ids,reason){
 failed=new Set(ids);lastPlan='';record('error',reason);
}
function clearFault(reason){
 if(!failed.size)return;failed.clear();lastPlan='';lastEvent=null;record('success',reason);
}
function allocate(){
 const requested=sum(all,a=>a.want);
 all.forEach(a=>{a.status=failed.has(a.id)?'down':a.slow?'warn':'ok';a.qps=a.status==='down'?0:a.want;a.extra=0;});
 let routes=[],unserved=0;
 all.filter(a=>a.status==='down').forEach(src=>{
   let remaining=src.want;
   for(const group of [all.filter(t=>t.model===src.model&&t.status==='ok'),all.filter(t=>t.model!==src.model&&t.status==='ok'),all.filter(t=>t.status==='warn')]){
     const choices=group.filter(t=>t.qps<t.cap).sort((a,b)=>a.qps/a.cap-b.qps/b.cap);
     for(const dst of choices){
       if(!remaining)break;
       const moved=Math.min(remaining,dst.cap-dst.qps);
       if(moved<=0)continue;
       dst.qps+=moved;dst.extra+=moved;remaining-=moved;
       routes.push({src:src.id,dst:dst.id,moved,kind:src.model===dst.model?'同模型':'跨模型'});
     }
   }
   unserved+=remaining;
 });
 const actual=sum(all,a=>a.qps);
 all.forEach(a=>{
   a.load=Math.round(a.qps/a.cap*100);
   a.ms=a.status==='down'?0:Math.round((a.slow?510:135)+a.load*2.2+18*Math.sin(step/2+a.seed));
 });
 const rep=routes[0],signature=rep?rep.src+'>'+rep.dst:'';
 if(signature && signature!==lastPlan){
   const source=all.find(a=>a.id===rep.src),dest=all.find(a=>a.id===rep.dst);
   lastEvent={source,dest,kind:rep.kind};record('success',keyName(source)+' → '+keyName(dest)+' · '+rep.kind+'接管');
 }
 lastPlan=signature;
 return {requested,actual,unserved,routes};
}
function paint(res){
 q('hl-clock').textContent=clock();
 q('hl-total').innerHTML=fmt(res.actual)+'<span class="suffix">req/s</span>';
 q('hl-incoming').textContent='入口 '+fmt(res.requested)+' /s · 未分配 '+fmt(res.unserved)+' /s';
 const down=all.filter(a=>a.status==='down').length,warn=all.filter(a=>a.status==='warn').length;
 q('hl-online').textContent=(all.length-down)+' / '+all.length;
 q('hl-health-note').textContent=warn+' 条延迟 · '+down+' 条故障 · '+all.filter(a=>a.extra>0).length+' 条接管';
 const total=sum(all,chars),cost=sum(all,a=>a.chars*a.m.rate/1e6);
 q('hl-chars').innerHTML=(total/10000).toFixed(1)+'<span class="suffix">万</span>';
 q('hl-chars-note').textContent='5 个模型 · '+all.length+' 条 API 独立统计';
 q('hl-cost').textContent=money(cost);
 q('hl-gateway').textContent=fmt(res.requested);
 recent.push(res.actual);recent=recent.slice(-12);
 const lo=Math.min(...recent)-8,hi=Math.max(...recent)+8;
 q('hl-spark').setAttribute('points',recent.map((v,i)=>[(i/Math.max(1,recent.length-1))*75,20-(v-lo)/(hi-lo)*18].join(',')).join(' '));
 mData.forEach(m=>{
  q('hl-model-'+m.apis[0].id).textContent=fmt(sum(m.apis,a=>a.qps))+' /s';q('hl-pool-'+m.apis[0].id).classList.toggle('off',m.apis.every(a=>a.status==='down'));
  q('hl-tree-model-'+m.apis[0].id).style.setProperty('--weight',sum(m.apis,chars));
  q('hl-tree-pct-'+m.apis[0].id).textContent=Math.round(sum(m.apis,chars)/total*100)+'%';
 });
 q('hl-tree').style.setProperty('--top-size',sum(mData.slice(0,2),m=>sum(m.apis,chars))+'fr');
 q('hl-tree').style.setProperty('--bottom-size',sum(mData.slice(2),m=>sum(m.apis,chars))+'fr');
 all.forEach(a=>{
  const ep=q('hl-ep-'+a.id), btn=ep.querySelector('button'), chip=q('hl-health-'+a.id),tk=q('hl-tk-'+a.id);
  ep.className='endpoint '+a.status+(a.extra?' takeover':'');
  ep.style.setProperty('--speed',Math.max(.34,1.65-a.qps/110).toFixed(2)+'s');
  btn.classList.toggle('selected',a.id===selected);
  btn.setAttribute('aria-pressed',String(a.id===selected));
  btn.setAttribute('aria-label',keyName(a)+' '+states[a.status]+' '+a.qps+' 请求每秒'+(a.extra?' 接管 '+a.extra:''));
  q('hl-q-'+a.id).textContent=a.qps;
  q('hl-lat-'+a.id).textContent=a.status==='down'?'故障 · 0流量':a.extra?'接管 +'+a.extra+' /s':a.ms+' ms'+(a.status==='warn'?' · 慢':'');
  q('hl-bar-'+a.id).style.width=a.load+'%';
  chip.className='health-chip '+a.status+(a.id===selected?' selected':'')+(a.extra?' takeover':'');
  chip.setAttribute('aria-label',keyName(a)+' '+states[a.status]);
  chip.setAttribute('aria-pressed',String(a.id===selected));
  tk.classList.toggle('selected',a.id===selected);tk.style.setProperty('--weight',a.chars);
  tk.setAttribute('aria-label',keyName(a)+' '+fmt(a.chars)+' 字符');
 });
 const biggest=[...all].sort((a,b)=>b.load-a.load).slice(0,6);
 const a=getSelected();
 q('pick').textContent=keyName(a)+' · '+states[a.status]+' · '+(a.ms?a.ms+' ms':'无响应')+' · '+a.load+'% · '+fmt(a.chars)+' 字符 · '+money(a.chars*a.m.rate/1e6);
 if(!biggest.some(x=>x.id===a.id))biggest[5]=a;
 biggest.forEach((x,i)=>{
  const row=q('hl-load-row-'+i);
  row.dataset.api=x.id;row.classList.toggle('selected',x.id===selected);
  q('hl-load-name-'+i).textContent=x.model+' '+n2(x.idx);
  const fill=q('hl-load-fill-'+i);fill.style.width=x.load+'%';fill.style.setProperty('--color',x.load>90?'#db9b41':x.m.color);
  q('hl-load-pct-'+i).textContent=x.load+'%';
 });
 q('hl-detail-title').textContent=keyName(a);
 q('hl-detail-state').textContent=states[a.status]+(a.extra?' · 正在接管':'');
 q('hl-detail-state').style.color=a.status==='down'?'var(--red)':a.status==='warn'?'var(--yellow)':'var(--green)';
 q('hl-detail-qps').textContent=a.qps+' /s';q('hl-detail-ms').textContent=a.status==='down'?'—':a.ms+' ms';q('hl-detail-load').textContent=a.load+'%';
 q('hl-detail-chars').textContent=fmt(a.chars);q('hl-detail-cost').textContent=money(a.chars*a.m.rate/1e6);q('hl-detail-extra').textContent='+'+a.extra+' /s';
 const rep=res.routes[0], diverted=sum(res.routes,r=>r.moved), cross=sum(res.routes.filter(r=>r.kind==='跨模型'),r=>r.moved);
 q('hl-route-note').textContent=res.routes.length?'正在接管 '+diverted+' req/s · '+res.routes.length+' 条分流路径 · 跨模型 '+cross+' /s':'全部可用请求按容量分流 · 无故障接管';
 q('hl-transfers').innerHTML=res.routes.map(r=>{const from=all.find(x=>x.id===r.src),to=all.find(x=>x.id===r.dst);return '<div class="transfer-chip"><span class="from">'+from.model+' '+n2(from.idx)+'</span><span>→</span><span class="to">'+to.model+' '+n2(to.idx)+'</span><strong>+'+r.moved+' /s</strong></div>';}).join('');
 const chosen=rep?all.find(a=>a.id===rep.src):a;const dest=rep?all.find(a=>a.id===rep.dst):null;
 const flow=[{cls:rep?'error':'',name:keyName(chosen),desc:rep?'检测到故障':'当前选中 API'},{cls:rep?'active':'',name:rep?keyName(dest):'同模型 API 池',desc:rep?rep.kind+'接管':'优先同模型分流'},{cls:rep?'active':'',name:rep?('+'+diverted+' req/s'):'自动备用路由',desc:rep?'流量已重新分配':'整组故障时启用'}];
 q('hl-flow').innerHTML=flow.map(f=>'<div class="stage '+f.cls+'"><b>'+f.name+'</b>'+f.desc+'</div>').join('');
}
function tick(advance){
 if(advance){
  step++;
  if(!manual && step%9===0){
   if(failed.size)clearFault('故障线路恢复，重新加入调度池');
   else{const pool=mData[autoIndex%mData.length];autoIndex++;const a=pool.apis[1];setFault([a.id],keyName(a)+' 健康检测失败，触发自动分流');}
  }
  all.forEach(a=>{a.want=Math.max(5,Math.min(a.cap,Math.round(a.base+9*Math.sin(step*.71+a.seed)+5*Math.cos(step*.31+a.seed/2))));});
 }
 const res=allocate();
 if(advance)all.forEach(a=>{a.chars+=a.qps*120;});
 paint(res);
}
function select(id){selected=id;tick(false);}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!root.contains(b))return;
 if(b.dataset.api){select(b.dataset.api);return;}
 if(b.id==='hl-pause'){
  paused=!paused;root.classList.toggle('paused',paused);q('hl-live').classList.toggle('paused',paused);q('hl-live-label').textContent=paused?'模拟已暂停':'实时模拟';b.textContent=paused?'继续演示':'暂停演示';
 }else if(b.id==='hl-fail-api'){manual=true;const a=getSelected();setFault([a.id],keyName(a)+' 模拟请求失败，启动同模型切换');tick(false);}
 else if(b.id==='hl-fail-model'){manual=true;const a=getSelected();setFault(a.m.apis.map(x=>x.id),a.model+' API 池整体故障，启动跨模型切换');tick(false);}
 else if(b.id==='hl-reset'){manual=false;clearFault('全部模拟故障已恢复');tick(false);}
});
setFault([all[1].id],'Google API 02 健康检测失败，启动自动分流');
tick(false);
const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return;}if(!paused&&!document.hidden)tick(true);},1500);
})();

}
