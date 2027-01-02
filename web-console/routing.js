'use strict';
const vendors={openai:'OpenAI',gemini:'Google Gemini',google_translate:'Google 翻译',deepseek:'DeepSeek',deepl:'DeepL',deepl_free:'DeepL Free',qwen:'通义千问'};
const strategies={balanced:'负载与权重',latency:'低延迟优先',priority:'固定优先级'};
const routeUI={tab:'pool',query:'',state:'all',closed:new Set()};
function groupAPIs(rows){
 const groups=new Map();
 for(const m of rows){
  const key=JSON.stringify([m.provider,m.model]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(m);
 }
 return [...groups.values()];
}
function poolRows(rows,q,filter){
 const state=m=>!m.enabled?'off':!m.configured?'missing':'on';
 const groups=groupAPIs(rows);
 return groups.map(group=>{
  const base=group[0], vendor=vendors[base.provider]||base.provider;
  const visible=group.filter(m=>(filter==='all'||state(m)===filter)&&[m.provider,vendor,m.model,m.name,'#'+m.credential_slot].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  if(!visible.length)return '';
  return `<details class="api-group" data-group="${esc(base.id)}" ${routeUI.closed.has(base.id)?'':'open'}>
   <summary><span class="vendor v-${esc(base.provider)}">${esc(vendor.slice(0,1))}</span>
   <span><b>${esc(vendor)}</b><span class="mid"> / </span>${esc(base.model)}</span>
   <span class="count">${visible.length===group.length?'':visible.length+'/'}${group.length} 条 API</span></summary>
   <div class="paths">${visible.map(m=>`<div class="endpoint">
    <div><b>${esc(m.name)}</b><small>密钥槽位 #${num(m.credential_slot)}</small></div>
    <div><small>优先级</small>P${num(m.priority)}</div>
    <div><small>并发上限</small>${num(m.max_parallel)}</div>
    <div><small>分流权重</small>${num(m.weight)}</div>
    <div><small>平均耗时</small>${m.avg_latency_ms>0?num(m.avg_latency_ms)+' ms':'暂无样本'}</div>
    <div><small>每百万字符</small>${Number(m.price_per_million_chars)?'$'+esc(m.price_per_million_chars):'未设单价'}</div>
    <div><span class="tag ${{on:'green',missing:'amber',off:''}[state(m)]}">${{on:'已启用',missing:'缺少密钥',off:'已停用'}[state(m)]}</span></div>
    <div><button data-pool-edit="${esc(m.id)}">编辑</button>${typeof changeAPI==="function"?`<button data-switch="${esc(m.id)}">${m.enabled?"停用":"启用"}</button>`:""}</div>
   </div>`).join('')}</div>
   <div class="group-foot">${typeof changeAPI==="function"?`<button data-switch-group="${esc(base.id)}">${group.some(x=>x.enabled)?"停用整组":"启用整组"}</button>`:""}<button data-pool-clone="${esc(base.id)}">${icon('plus')}增加 API</button><button data-pool-grant="${esc(base.id)}">授权模型池</button></div></details>`
 }).join('')||'<div class="empty">没有符合条件的 API，请调整搜索或状态筛选。</div>'
}
function routingPanel(){
 const t=data.translation||{},rows=cx().models,ready=rows.filter(m=>m.enabled&&m.configured).length;
 const tabs=[['pool','模型与 API'],['policy','路由策略与语言']];
 const cfg=`<div class="route-track"><div>${icon('chat')}<span>翻译请求<small>校验授权与额度</small></span></div><i></i><div>${icon('translation')}<span>${esc(strategies[t.routingMode]||strategies.balanced)}<small>${t.fallbackEnabled===false?'仅同模型切换':'允许跨模型切换'}</small></span></div><i></i><div>${icon('agents')}<span>${groupAPIs(rows).length} 个模型 · ${rows.length} 条 API<small>${ready} 条已启用且有密钥</small></span></div></div>`;
 const search=`<div class="filters"><div>${icon('search')}<input id="api-search" aria-label="搜索模型或 API" placeholder="搜索服务商、模型或 API" value="${esc(routeUI.query)}"></div><select id="api-state" aria-label="API 状态">${Object.entries({all:'全部状态',on:'已启用且有密钥',missing:'缺少密钥',off:'已停用'}).map(([k,n])=>`<option value="${k}" ${routeUI.state===k?'selected':''}>${n}</option>`).join('')}</select><button class="primary" id="new-provider">${icon('plus')}新增模型 / API</button></div>`;
 const empty=`<div class="no-model"><div class="emblem">${icon('translation')}</div><h2>添加第一个翻译模型</h2><p class="muted">选择服务商并填写模型标识，再到服务端配置密钥。<br>同一模型可添加多条 API，分别设置并发上限和权重。</p><div class="actions">${['openai','deepseek','gemini','google_translate','deepl','qwen'].map(k=>`<button data-first="${k}">${vendors[k]}</button>`).join('')}</div><a href="preview.html#translation">查看多模型路由示例</a></div>`;
 return cfg+`<div class="tabs">${tabs.map(([k,n])=>`<button data-route-tab="${k}" aria-pressed="${k===routeUI.tab}">${n}</button>`).join('')}</div>`+
 (routeUI.tab==='policy'?translationView():`<section class="card route-card">${rows.length?search+'<div id="api-list">'+poolRows(rows,routeUI.query,routeUI.state)+'</div>':empty}
 <details class="key-info"><summary>密钥配置与成本说明</summary><p>在服务端 Secrets 中设置密钥。例如 OpenAI 的槽位 1 对应 HAITUO_OPENAI_KEY，槽位 2 对应 HAITUO_OPENAI_KEY_2。同一密钥不要重复配置到多个槽位。可按需增加槽位。</p><p>已启用表示开关打开且服务端已配置密钥，连通性需单独测试。平均耗时来自成功请求的加权平均。按字符计算的美元成本为估算值，实际费用以服务商账单为准。</p></details></section>`)
}
function bindPools(){
 document.querySelectorAll('[data-route-tab]').forEach(b=>b.onclick=()=>{if(routeUI.tab!==b.dataset.routeTab){routeUI.tab=b.dataset.routeTab;render()}});
 document.querySelectorAll('[data-first]').forEach(b=>b.onclick=()=>poolModelDialog({provider:b.dataset.first,name:vendors[b.dataset.first]},false,true));
 const list=$('#api-list');if(!list)return;
 const update=()=>{routeUI.query=$('#api-search').value;routeUI.state=$('#api-state').value;list.innerHTML=poolRows(cx().models,routeUI.query,routeUI.state)};
 $('#api-search').oninput=update;$('#api-state').onchange=update;
 list.addEventListener('toggle',e=>{const k=e.target.dataset.group;if(k)e.target.open?routeUI.closed.delete(k):routeUI.closed.add(k)},true);
 list.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.switch||b.dataset.switchGroup)return changeAPI(b.dataset.switch||b.dataset.switchGroup,!!b.dataset.switchGroup);const {poolEdit,poolClone,poolGrant}=b.dataset;
  const m=cx().models.find(x=>x.id===(poolEdit||poolClone||poolGrant));if(!m)return;
  if(!poolGrant)return poolModelDialog(m,!!poolClone);
  dialog('授权整个模型池',`<p>${esc(m.name)} · ${esc(m.model)}</p><label>商户</label><select name="merchant_id" required>${options(data.merchants)}</select><label>授权范围</label><select name="allowed"><option value="true">允许使用整个模型池</option><option value="false">撤销整个模型池授权</option></select>`,v=>api('pool_grant',{merchant_id:v.merchant_id,id:m.id,allowed:v.allowed==='true'}))
 };
}
