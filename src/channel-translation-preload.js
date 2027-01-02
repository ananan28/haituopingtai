'use strict';
const {createHash}=require('node:crypto');
const hash=text=>createHash('sha256').update(text.normalize('NFKC').replace(/\s+/gu,' ').trim()).digest('hex');
function install({window,document,ipc,adapter={}}){
 const rootSelector=adapter.rootSelector||'[data-message-id]',sourceSelector=adapter.sourceSelector||'.module-message__text, .MessageText, .module-message-body__text';
 const attr=adapter.slotAttribute||'data-ht-signal-translation',slotSelector='['+attr+']';
 const configRoute=adapter.configRoute||'signal:translation:config',requestRoute=adapter.requestRoute||'signal:translation:request';
 let observer,timer,stopped=false,config;const records=new WeakMap();
 function dispose(){stopped=true;observer?.disconnect();if(timer)window.clearTimeout(timer);document.removeEventListener('copy',copy,true);}
 function schedule(){if(stopped||timer)return;timer=window.setTimeout(()=>{timer=null;scan();},16);}
 function copy(event){
  const selection=window.getSelection?.();if(!selection?.rangeCount||!event.clipboardData)return;
  const fragment=selection.getRangeAt(0).cloneContents();const slots=fragment.querySelectorAll(slotSelector);if(!slots.length)return;
  for(const slot of slots)slot.remove();const holder=document.createElement('div');holder.append(fragment);
  const html=holder.innerHTML;for(const br of holder.querySelectorAll('br'))br.replaceWith('\n');
  event.clipboardData.setData('text/plain',holder.innerText || holder.textContent);event.clipboardData.setData('text/html',html);event.preventDefault();
 }
 function scan(){
  if(stopped||!config?.enabled)return;
  for(const root of document.querySelectorAll(rootSelector)){
   const source=root.querySelector(sourceSelector);if(!source?.textContent.trim())continue;
   const messageId=root.getAttribute('data-message-id');
   const description=adapter.describe ? adapter.describe(root,source,config) : {key:messageId,sourceText:source.textContent,payload:{messageId,lang:config.lang}};
   if(!description)continue;
   const signature=description.key+'\0'+config.lang+'\0'+(adapter.describe ? description.sourceText : source.innerHTML);
   if(records.get(root)?.signature===signature)continue;
   for(const old of root.querySelectorAll(slotSelector))old.remove();
   const slot=document.createElement('div');slot.setAttribute(attr,'');slot.style.cssText='font-size:inherit;opacity:.85;padding:4px 0;white-space:pre-wrap;user-select:none;';slot.textContent='翻译中…';
   const record={signature,slot};records.set(root,record);source.parentNode.append(slot);
   const attempt=()=>{
    slot.textContent='翻译中…';
    ipc.invoke(requestRoute,{...description.payload,...(description.payload.sourceText!==undefined?{sourceRevision:hash(description.sourceText)}:{})}).then(result=>{
     if(stopped||!root.isConnected||records.get(root)!==record)return;
     if(!result?.ok||typeof result.text!=='string')throw new Error('Translation failed');slot.textContent=result.text;
    }).catch(()=>{
     if(stopped||!root.isConnected||records.get(root)!==record)return;
     slot.textContent='翻译失败，点击重试';slot.onclick=()=>{slot.onclick=null;attempt();};
    });
   };attempt();
  }
 }
 ipc.invoke(configRoute).then(value=>{
  if(stopped||!value?.enabled)return;config=value;
  observer=new window.MutationObserver(changes=>{if(changes.some(c=>!(c.target.nodeType===1?c.target:c.target.parentElement)?.closest?.(slotSelector)))schedule();});
  observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:adapter.attributeFilter||['data-message-id']});
  document.addEventListener('copy',copy,true);scan();
 }).catch(()=>{});
 ipc.on?.('translation:preferences-changed',(_event,value)=>{if(config&&typeof value?.receiveLanguage==='string'){config={...config,lang:value.receiveLanguage};scan();}});
 window.addEventListener('pagehide',dispose,{once:true});return dispose;
}
module.exports={install};
