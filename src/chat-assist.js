'use strict';
const {accountAllowed}=require('./channel-identity');
const {languages,localTranslate}=require('./chat-language');

// Runs in an isolated world. Inspect selections or opt-in message selectors, excluding editable fields.
function pageAction({op,token,text,translation,mode,composer,inbound,auto}) {
  const state=globalThis.__htAssist ||= {pairs:new Map()};
  const forbidden='input,textarea,select,form,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[data-ht-slot],[data-ht-inline],[data-testid="quoted-message"],button,script,style';
  const visible=node=>node?.isConnected && node.getClientRects().length>0;
  function restore(node,pair) {
    if(pair.hidden)node.style.display=pair.display;
    pair.label.remove(); state.pairs.delete(node);
  }
  function update(node,pair,only){
    if(!node.isConnected || !pair.label.isConnected || node.nextSibling!==pair.label || node.textContent!==pair.source){
      restore(node,pair); return;
    }
    if(only!==pair.hidden){
      node.style.display=only?'none':pair.display;
      pair.hidden=only;
    }
  }
  if(op==='mode'||op==='clear'){
    for(const [node,pair] of state.pairs){
      if(op==='clear')restore(node,pair); else update(node,pair,mode==='translation');
    }
    if(op==='clear'){delete state.pick;delete state.next;delete state.seen;}
    return {ok:true};
  }
  if(op==='scan' && inbound){
    state.seen ||= new WeakMap();
    for(const node of [...document.querySelectorAll(inbound)].reverse().slice(0,40)){
      if(!(node instanceof HTMLElement)||!visible(node)||node.closest(forbidden)||node.querySelector(forbidden)||node.querySelector('img,a,svg,video') ||
        node.parentElement.querySelector('[data-ht-slot][data-ht-state="hit"]') || state.pairs.has(node))continue;
      const rect=node.getBoundingClientRect();
      if(rect.bottom<0||rect.top>innerHeight)continue;
      const source=node.textContent;
      if(!source.trim()||source.length>2000||state.seen.get(node)===source)continue;
      state.seen.set(node,source);
      state.next={node,source,token};
      return {ok:true,text:source.trim()};
    }
    return {ok:false};
  }
  if(op==='pick'){
    delete state.pick;
    const sel=getSelection();
    if(!sel?.rangeCount||sel.isCollapsed)return {ok:false};
    const range=sel.getRangeAt(0);
    const leaf=range.commonAncestorContainer;
    const node=leaf.nodeType===1?leaf:leaf.parentElement;
    if(!visible(node)||node.closest(forbidden)||node.querySelector(forbidden))return {ok:false};
    const value=sel.toString().trim();
    if(!value||value.length>4000)return {ok:false};
    if(node instanceof HTMLElement && node.textContent.trim()===value && !node.querySelector('a,img,video,audio,svg') &&
        !node.matches('body,html,a') && !node.closest('a') && node.children.length<=8){
      state.pick={node,source:node.textContent,token};
    }
    return {ok:true,text:value,inline:!!state.pick};
  }
  if(op==='show'){
    const pick=auto?state.next:state.pick;
    if(!pick||pick.token!==token||!visible(pick.node)||pick.node.textContent!==pick.source||
       pick.source.trim()!==text || pick.node.closest(forbidden))return {ok:false};
    const node=pick.node;
    if(state.pairs.has(node))restore(node,state.pairs.get(node));
    if(state.pairs.size>=80)restore(...state.pairs.entries().next().value);
    const label=document.createElement('span');
    label.setAttribute('data-ht-inline','manual');
    label.dir='auto';
    label.style.cssText='display:block;white-space:pre-wrap;overflow-wrap:anywhere;padding:3px 0;font-size:inherit;line-height:1.5;color:inherit';
    label.textContent=translation;
    node.after(label);
    const pair={label,source:pick.source,display:node.style.display,hidden:false};
    state.pairs.set(node,pair);
    update(node,pair,mode==='translation');
    if(!state.observer){
      state.observer=new MutationObserver(()=>{
        for(const [el,item] of state.pairs)update(el,item,item.hidden);
      });
      state.observer.observe(document,{subtree:true,childList:true,characterData:true});
    }
    return {ok:true};
  }
  if(op==='focus' && composer){
    const targets=[...document.querySelectorAll(composer)].filter(el=>visible(el)&&
      !el.closest('[aria-disabled="true"],[inert]') && !el.querySelector('img,video,[contenteditable="false"]') &&
      ((el.isContentEditable && !el.textContent.trim()) || (el.tagName==='TEXTAREA' && !el.value && !el.readOnly && !el.disabled)));
    if(targets.length!==1)return {ok:false};
    targets[0].focus();
    return {ok:document.activeElement===targets[0]};
  }
  return {ok:false};
}

function invokePage(wc,command){
  return wc.executeJavaScriptInIsolatedWorld(1007,[{code:'('+pageAction.toString()+')('+JSON.stringify(command)+')'}]);
}

function createAssist({access,manager,registry,translate,local=localTranslate,invoke=invokePage}){
  const pending=new WeakSet();
  const results=new WeakMap(),scans=new WeakMap();
  return async function assist(id,request){
    const identity=access.current(),revision=access.revision();
    const entry=manager?.currentView(id),wc=entry?.view.webContents;
    const valid=()=>accountAllowed(identity,id)&&access.revision()===revision && access.can('basic-translate') &&
      !!entry && manager.currentView(id)===entry && !wc.isDestroyed() && entry.view.getVisible();
    if(!valid()||!request||typeof request!=='object')return {ok:false,error:'请先打开渠道账号。'};
    const url=wc.getURL();
    const page=wc.mainFrame;
    const current=()=>valid()&&wc.mainFrame===page&&wc.getURL()===url;
    const {op,lang,text,engine,mode}=request;
    if(op==='mode'||op==='clear'){
      scans.delete(wc);
      if(op==='clear')results.delete(wc);
      return invoke(wc,{op,mode});
    }
    if(op==='scan'){
      const p=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      if(!identity.local||!p?.inbound||!languages.has(lang)||!['local','phrases'].includes(engine)||scans.has(wc))return {ok:false};
      const token=require('node:crypto').randomUUID();
      scans.set(wc,token);
      try{
        const next=await invoke(wc,{op,token,inbound:p.inbound});
        if(!next.ok||!current()||scans.get(wc)!==token)return {ok:false};
        const answer=await local(next.text,lang,engine);
        if(!answer.ok||!current()||scans.get(wc)!==token)return {ok:false};
        return await invoke(wc,{op:'show',token,text:next.text,translation:answer.text,mode,auto:true});
      }finally{if(scans.get(wc)===token)scans.delete(wc);}
    }
    if(op==='pick'){
      const token=require('node:crypto').randomUUID();
      const selected=await invoke(wc,{op,token});
      if(!current()||!selected.ok)return {ok:false,error:'请选中一条文字消息，或粘贴到右栏。'};
      return {...selected,token};
    }
    if(op==='insert'){
      const result=results.get(wc), p=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      if(!p?.composer||!result||result.url!==url||result.page!==page||result.answer!==text || !current())
        return {ok:false,error:'请复制译文到当前聊天输入框。'};
      wc.focus();
      const focused=await invoke(wc,{op:'focus',composer:p.composer});
      if(!current()||!focused.ok)return {ok:false,error:'未找到唯一的空白聊天输入框，请复制译文。'};
      await wc.insertText(result.answer);
      results.delete(wc);
      return {ok:true};
    }
    if(op!=='translate'||!languages.has(lang)||typeof text!=='string'||!text.trim()||text.length>4000||pending.has(wc))
      return {ok:false,error:'请确认文本长度为 1 至 4000 字，并等待上一条翻译完成。'};
    pending.add(wc);
    try{
      let result;
      if(identity.local)result=await local(text,lang,engine);
      else{
        if(!access.can('translate')||!(await access.authorize('translate')).ok||!current())return {ok:false,error:'翻译权限已过期'};
        result={ok:true,...await translate({scope:identity.scope,accountId:id,conversationId:'manual',question:text,language:lang})};
      }
      if(!current())return {ok:false,error:'页面已切换，已丢弃旧译文。'};
      if(!result.ok)return result;
      if(request.direction==='out')results.set(wc,{url,page,answer:result.text});
      if(request.direction==='in' && typeof request.token==='string'){
        result.inline=(await invoke(wc,{op:'show',token:request.token,mode,text,translation:result.text}).catch(()=>({ok:false}))).ok;
      }
      return current()?result:{ok:false,error:'页面已切换'};
    }finally{pending.delete(wc);}
  };
}
module.exports={createAssist,invokePage};
