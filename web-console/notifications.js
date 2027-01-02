'use strict';
const alertEvents={api_failure:'单条 API 故障',model_failure:'整组模型不可用',recovery:'线路恢复',low_quota:'字符余额不足',order_paid:'充值订单入账',support_message:'客服新消息'};
function notificationPage(){
 const channels=[
 ['telegram','Telegram 机器人','向指定的个人、群组或频道发送提醒。',[['chatId','Chat ID 或频道用户名','-100… 或 @channel']]],
 ['whatsapp','WhatsApp Business','主动通知前需取得收件人同意并使用已获批的模板。',[['phone','接收号码（国际格式）','+ 国家码和手机号'],['phoneId','发送号码 ID','Meta Phone Number ID'],['template','消息模板名称','haituo_alert'],['language','模板语言','zh_CN']]]];
 return `<div class="notice">当前仅保存推送草稿，不会对外发送。请勿在页面填写 Bot Token、访问令牌或聊天正文。</div>
 <div class="split notify-panels">${channels.map(([k,name,help,fields])=>{
 const d=data.notifications?.drafts?.find(x=>x.channel===k);
 const renderField=([id,label,hint])=>`<label>${label}<input type="text" autocomplete="off" name="${id}" value="${esc(d?.fields?.[id]??(id==='language'?'zh_CN':''))}" maxlength="128" placeholder="${hint}"></label>`;
 const key=k==='telegram'?'HAITUO_TELEGRAM_BOT_TOKEN':'HAITUO_WHATSAPP_ACCESS_TOKEN';
 return `<form class="card" data-draft="${k}"><div class="row"><h2>${name}</h2><span class="tag">未启用</span></div>
 <p class="muted">${help}</p><div class="dest">${renderField(fields[0])}</div>
 <details class="connection"><summary>接入设置 · 稍后填写</summary>${fields.slice(1).map(renderField).join('')}
 <p>服务端预留的密钥名称</p><button type="button" data-copy-name="${key}" title="复制密钥名称">${key}</button>
 <p>点击复制名称。后续在商业项目中配置一次令牌，修改提醒事件时无需重新填写。当前未开启发送服务。</p></details>
 <div class="presets"><button type="button" data-set="ops">运维提醒</button><button type="button" data-set="billing">财务提醒</button><button type="button" data-set="all">全选</button><button type="button" data-set="none">清空</button></div>
 <fieldset><legend>提醒事件</legend>${Object.entries(alertEvents).map(([id,label])=>`<label><input type="checkbox" name="events" value="${id}" ${d?.events.includes(id)?'checked':''}>${label}</label>`).join('')}</fieldset>
 <div class="summary-alert"></div><div class="row"><span class="muted">${d?'已保存 · '+esc(date(d.updatedAt)):'尚未保存'}</span><button class="primary" ${sampleMode?'disabled':''}>保存草稿</button></div></form>`
 }).join('')}</div>`
}
function bindNotifications(){
 document.querySelectorAll('[data-draft]').forEach(f=>{
 const refresh=()=>{let chosen=new FormData(f).getAll('events');f.querySelector('.summary-alert').textContent=chosen.length?'通知示例　海拓 · '+alertEvents[chosen[0]]+'，请登录工作台查看详情。':'勾选事件可预览通知内容。'};
 refresh();f.onchange=refresh;
 f.querySelector('[data-copy-name]').onclick=async e=>{const key=e.currentTarget.dataset.copyName;try{await navigator.clipboard.writeText(key);toast('已复制密钥名称')}catch{toast(key)}};
 f.querySelectorAll('[data-set]').forEach(button=>button.onclick=()=>{
  const ids={ops:['api_failure','model_failure','recovery'],billing:['order_paid','low_quota'],all:Object.keys(alertEvents),none:[]}[button.dataset.set];
  f.querySelectorAll('[name=events]').forEach(cb=>cb.checked=ids.includes(cb.value));refresh();
 });
 f.onsubmit=async e=>{
  e.preventDefault();if(sampleMode)return;
  const form=new FormData(f),events=form.getAll('events');form.delete('events');
  const fields=Object.fromEntries([...form].map(([k,v])=>[k,v.trim()]));
  const b=f.querySelector('button.primary');b.disabled=true;
  try{
   const drafts=await api('notification_save',{channel:f.dataset.draft,fields,events});
   if(!f.isConnected)return;
   data.notifications=drafts;
   f.querySelector('.row:last-child span').textContent='已保存 · '+date(drafts.drafts.find(x=>x.channel===f.dataset.draft).updatedAt);
   toast('已保存草稿，推送保持关闭');
  }catch(err){toast(err.message)}finally{b.disabled=false}
 };
 });
}
