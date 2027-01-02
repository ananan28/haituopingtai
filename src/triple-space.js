'use strict';
const selectors={
 whatsapp:'footer [contenteditable="true"][role="textbox"],footer [contenteditable="true"][data-lexical-editor]',
 telegram:'.input-message-input[contenteditable="true"],#editable-message-text,[contenteditable="true"].composer_rich_textarea',
 discord:'[data-slate-editor="true"][role="textbox"]',
 teams:'[contenteditable="true"].ck-editor__editable,[data-tid="ckeditor"] [contenteditable="true"]',
 zalo:'#richInput,[contenteditable="true"]#input_line_0',
 signal:'.module-composition-input__input,.ql-editor[contenteditable="true"],[data-testid="CompositionInput"] [contenteditable="true"]'
};
function permitted(channel,url){
 try{
  const u=new URL(url);
  if(channel==='signal')return u.protocol==='file:'&&u.pathname.endsWith('/background.html');
  if(channel.startsWith('whatsapp'))return u.origin==='https://web.whatsapp.com';
  return require('./chat-adapter').allowed(channel,url);
 }catch{return false}
}
// Runs in a dedicated isolated world. Do not replace a draft after focus or content changes.
function composer(selector,action){
 const el=document.activeElement;
 if(!el?.matches(selector)||!el.isContentEditable||!document.hasFocus())return null;
 const text=el.innerText,sel=window.getSelection();
 if(action==='read'){
  if(!sel?.isCollapsed||!el.contains(sel.focusNode)||!/[ \u00a0]{2}$/.test(text)||!text.trim()||text.length>20002)return null;
  const tail=sel.getRangeAt(0).cloneRange();tail.setEnd(el,el.childNodes.length);
  if(tail.toString().trim())return null;
  globalThis.htDraft={el,text,url:location.href};
  return text.slice(0,-2);
 }
 const old=globalThis.htDraft;delete globalThis.htDraft;
 if(!old||old.el!==el||old.text!==text||old.url!==location.href)return false;
 const range=document.createRange();range.selectNodeContents(el);sel.removeAllRanges();sel.addRange(range);
 return true;
}
function install(entry,access,translate,enabled){
 const wc=entry.view.webContents,kind=entry.channel.split('-')[0],selector=selectors[kind];
 if(!selector)return;
 let n=0,last=0,busy=false;
 const run=action=>wc.executeJavaScriptInIsolatedWorld(725,[{code:'('+composer.toString()+')('+JSON.stringify(selector)+','+JSON.stringify(action)+')'}]);
 const notify=msg=>entry.window.webContents.send('screenshot:error',msg);
 async function translateDraft(){
  busy=true;
  try{
   const revision=access.revision(),url=wc.getURL();
   const ok=()=>!wc.isDestroyed()&&entry.visible&&wc.isFocused()&&wc.getURL()===url&&access.revision()===revision&&access.current()?.scope===entry.scope&&access.can('translate');
   const text=await run('read');if(!text||!ok())return;
   const result=await translate(entry,text);
   if(!ok())return;
   if(!result?.text)throw Error('empty');
   if(await run('select')&&ok())await wc.insertText(result.text);
  }catch{if(entry.visible&&!wc.isDestroyed())notify('草稿翻译失败，原文保留。请检查模型与字符额度。')}
  finally{busy=false}
 }
 function input(event,key){
  if(key.type!=='keyDown')return;
  if(key.code!=='Space'||key.isAutoRepeat||key.isComposing||key.meta||key.control||key.alt||key.shift||!entry.visible||!enabled()||!access.can('translate')||!permitted(entry.channel,wc.getURL())){n=0;return}
  const now=Date.now();n=now-last<=450?n+1:1;last=now;
  if(n===3&&!busy){n=0;event.preventDefault();void translateDraft()}
 }
 wc.on('before-input-event',input);
 entry.cleanups.push(()=>wc.removeListener('before-input-event',input));
}
module.exports={install,permitted};
