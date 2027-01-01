'use strict';
const {createHash}=require('node:crypto');
const hash=text=>createHash('sha256').update(text.normalize('NFKC').replace(/\s+/gu,' ').trim()).digest('hex');
function install({window,document,ipc}){
 let observer,timer,stopped=false,config;const records=new WeakMap();
 function dispose(){stopped=true;observer?.disconnect();if(timer)window.clearTimeout(timer);document.removeEventListener('copy',copy,true);}
 function schedule(){if(stopped||timer)return;timer=window.setTimeout(()=>{timer=null;scan();},16);}
 function copy(event){
  const selection=window.getSelection?.();if(!selection?.rangeCount||!event.clipboardData)return;
  const fragment=selection.getRangeAt(0).cloneContents();const slots=fragment.querySelectorAll('[data-ht-signal-translation]');if(!slots.length)return;
  for(const slot of slots)slot.remove();const holder=document.createElement('div');holder.append(fragment);
  event.clipboardData.setData('text/plain',holder.textContent);event.clipboardData.setData('text/html',holder.innerHTML);event.preventDefault();
 }
 function scan(){
  if(stopped||!config?.enabled)return;
  for(const root of document.querySelectorAll('[data-message-id]')){
   const source=root.querySelector('.module-message__text, .MessageText, .module-message-body__text');if(!source?.textContent.trim())continue;
   const messageId=root.getAttribute('data-message-id'),signature=messageId+'\0'+source.textContent;
   if(records.get(root)?.signature===signature)continue;
   for(const old of root.querySelectorAll('[data-ht-signal-translation]'))old.remove();
   const slot=document.createElement('div');slot.setAttribute('data-ht-signal-translation','');slot.style.cssText='font-size:inherit;opacity:.85;padding:4px 0;white-space:pre-wrap;user-select:none;';slot.textContent='翻译中…';
   const record={signature,slot};records.set(root,record);source.parentNode.append(slot);
   const attempt=()=>{
    slot.textContent='翻译中…';
    ipc.invoke('signal:translation:request',{messageId,lang:config.lang,sourceRevision:hash(source.textContent)}).then(result=>{
     if(stopped||!root.isConnected||records.get(root)!==record)return;
     if(!result?.ok||typeof result.text!=='string')throw new Error('Translation failed');slot.textContent=result.text;
    }).catch(()=>{
     if(stopped||!root.isConnected||records.get(root)!==record)return;
     slot.textContent='翻译失败，点击重试';slot.onclick=()=>{slot.onclick=null;attempt();};
    });
   };attempt();
  }
 }
 ipc.invoke('signal:translation:config').then(value=>{
  if(stopped||!value?.enabled)return;config=value;
  observer=new window.MutationObserver(changes=>{if(changes.some(c=>!(c.target.nodeType===1?c.target:c.target.parentElement)?.closest?.('[data-ht-signal-translation]')))schedule();});
  observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-message-id']});
  document.addEventListener('copy',copy,true);scan();
 }).catch(()=>{});
 window.addEventListener('pagehide',dispose,{once:true});return dispose;
}
module.exports={install};
