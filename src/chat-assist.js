'use strict';
const {accountAllowed}=require('./channel-identity');
const {languages,localTranslate}=require('./chat-language');

// Runs in an isolated world. Inspect selections or opt-in message selectors, excluding editable fields.
function pageAction({op,token,text,translation,mode,composer,inbound,auto,chatTitle,delay,outbound,receiveSelector,sendSelector,groupChat,directChat,group,direct}) {
  const state=globalThis.__htAssist ||= {pairs:new Map()};
  const forbidden='input,textarea,select,form,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[data-ht-slot],[data-ht-inline],[data-testid="quoted-message"],[data-spoiler],.quoted-message,.reply,.ReplyMessage,.module-quote,.spoiler:not(.revealed),[aria-hidden="true"],button,script,style';
  const visible=node=>node?.isConnected && node.getClientRects().length>0;
  if(location.protocol==='https:'&&!['clear','mode'].includes(op)){
    const blocked=isLoginRoute(location.href)||
      [...document.querySelectorAll('input[type="password"],input[autocomplete="one-time-code"]')].some(visible);
    if(blocked){
      delete state.pick;delete state.next;delete state.reply;delete state.context;
      return {ok:false,login:true};
    }
  }
  function messageKey(node){
    const row=node.closest('[data-message-id],[data-id],[data-mid]');
    return row&&(row.getAttribute('data-message-id')||row.getAttribute('data-id')||row.getAttribute('data-mid'));
  }
  const title=()=>chatTitle?[...document.querySelectorAll(chatTitle)].find(visible):null;
  const peerOf=node=>{
    const peer=node.closest('[data-peer-id],[data-conversation-id],[data-chat-id]');
    return peer?.getAttribute('data-peer-id')||peer?.getAttribute('data-conversation-id')||peer?.getAttribute('data-chat-id')||'';
  };
  const snapshot=node=>{
    const heading=title();
    return {url:location.href,heading,name:heading?.textContent,peer:peerOf(node)};
  };
  function matches(node,stamp){
    return stamp.url===location.href && stamp.peer===peerOf(node) &&
      (!stamp.heading||(stamp.heading.isConnected&&stamp.heading.textContent===stamp.name));
  }
  const editors=()=>[...document.querySelectorAll(composer)].filter(el=>visible(el)&&!el.closest('[aria-disabled="true"],[inert]'));
  if(op==='context'){
    const heading=title(),name=heading?.textContent,editor=composer?editors()[0]:null;
    const peer=editor?peerOf(editor):heading?peerOf(heading):'';
    const before=state.context;
    if(!before||before.peer!==peer||before.heading!==heading||before.name!==name||before.editor!==editor||before.url!==location.href){
      state.context={heading,name,editor,peer,url:location.href,id:token};
    }
    return {id:state.context.id};
  }
  if(op==='snapshot'&&composer){
    const targets=editors(),heading=title();
    state.reply={token,editor:targets.length===1?targets[0]:null,heading,name:heading?.textContent,peer:targets.length===1?peerOf(targets[0]):null};
    return {ok:!!state.reply.editor};
  }
  if(op==='retry'){
    const pick=state.next;
    if(pick?.token===token)state.seen.set(pick.node,{source:pick.source,key:pick.key,out:pick.out,stamp:pick.stamp,until:Date.now()+delay});
    return {ok:true};
  }
  function restore(node,pair) {
    if(pair.hidden)node.style.display=pair.display;
    pair.label.remove(); state.pairs.delete(node);state.seen?.delete(node);
  }
  function update(node,pair,only){
    if(!node.isConnected || !matches(node,pair.stamp) || !pair.label.isConnected || node.nextSibling!==pair.label || node.textContent!==pair.source || (pair.inbound&&!node.matches(pair.inbound)) || (pair.opposite&&node.matches(pair.opposite)) || pair.key!==messageKey(node)){
      restore(node,pair); return;
    }
    if(pair.out)only=false;
    if(only!==pair.hidden){
      node.style.display=only?'none':pair.display;
      pair.hidden=only;
    }
  }
  if(op==='mode'||op==='clear'){
    for(const [node,pair] of state.pairs){
      if(op==='clear')restore(node,pair); else update(node,pair,mode==='translation');
    }
    if(op==='clear'){delete state.context;state.observer?.disconnect();delete state.observer;delete state.pick;delete state.next;delete state.seen;delete state.reply;}
    return {ok:true};
  }
  if(op==='scan' && inbound){
    state.seen ||= new WeakMap();
    const restricted=group===false||direct===false;
    if(restricted&&(groupChat||directChat)){
      const g=!!(groupChat&&document.querySelector(groupChat)),d=!!(directChat&&document.querySelector(directChat));
      if(g===d||!(g?group:direct))return {ok:false};
    }
    for(const [el,item] of state.pairs)update(el,item,item.hidden);
    const nodes=document.querySelectorAll(inbound);
    for(let i=nodes.length-1;i>=0;i--){
      const node=nodes[i];
      if(!(node instanceof HTMLElement)||state.pairs.has(node))continue;
      const rect=node.getBoundingClientRect();
      if(rect.bottom<=0||rect.top>=innerHeight||rect.right<=0||rect.left>=innerWidth||!visible(node))continue;
      if(node.closest(forbidden)||node.querySelector(forbidden+',img,a,svg,video')||
        node.parentElement.querySelector('[data-ht-slot][data-ht-state="hit"]'))continue;
      if(restricted&&!groupChat&&!directChat){
        const type=node.closest('[data-chat-type]')?.getAttribute('data-chat-type');
        if(type!==(group?'group':direct?'direct':null))continue;
      }
      // Bind direction at selection time, even when only one direction is enabled.
      const received=!!(receiveSelector&&node.matches(receiveSelector));
      const sent=!!(sendSelector&&node.matches(sendSelector));
      if(receiveSelector&&sendSelector&&received===sent)continue;
      const out=!!(outbound&&node.matches(outbound));
      const source=node.textContent;
      const seen=state.seen.get(node);
      const key=messageKey(node);
      if(!source.trim()||source.length>2000||(seen?.source===source&&seen.key===key&&seen.out===out&&matches(node,seen.stamp)&&seen.until>Date.now()))continue;
      const stamp=snapshot(node);
      state.seen.set(node,{source,key,stamp,out,until:Date.now()+20000});
      state.next={node,source,token,inbound:(out?sendSelector:receiveSelector)||inbound,
        opposite:out?receiveSelector:sendSelector,key,stamp,out};
      const chat=stamp.peer||location.hash.slice(1);
      return {ok:true,text:source.trim(),messageId:messageKey(node),conversation:chat||title()?.textContent?.trim()};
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
      state.pick={node,source:node.textContent,token,key:messageKey(node),stamp:snapshot(node)};
    }
    return {ok:true,text:value,inline:!!state.pick};
  }
  if(op==='show'){
    const pick=auto?state.next:state.pick;
    if(!pick||pick.token!==token||!matches(pick.node,pick.stamp)||!visible(pick.node)||pick.node.textContent!==pick.source||
       pick.source.trim()!==text || pick.key!==messageKey(pick.node) || pick.node.closest(forbidden))return {ok:false};
    const node=pick.node;
    if(auto&&(!node.matches(pick.inbound)||(pick.opposite&&node.matches(pick.opposite))||state.pairs.has(node)))return {ok:false};
    if(state.pairs.has(node))restore(node,state.pairs.get(node));
    if(state.pairs.size>=80)restore(...state.pairs.entries().next().value);
    const label=document.createElement('span');
    label.setAttribute('data-ht-inline',auto?'auto':'manual');
    label.dir='auto';
    label.style.cssText='display:block;white-space:pre-wrap;overflow-wrap:anywhere;padding:3px 0;font-size:inherit;line-height:1.5;color:inherit';
    label.textContent=pick.out?'回译 · '+translation:translation;
    node.after(label);
    const pair={label,stamp:pick.stamp,out:pick.out,key:pick.key,inbound:pick.inbound,opposite:pick.opposite,source:pick.source,display:node.style.display,hidden:false};
    state.pairs.set(node,pair);
    update(node,pair,mode==='translation');
    if(!state.observer){
      state.observer=new MutationObserver(()=>{
        for(const [el,item] of state.pairs)update(el,item,item.hidden);
      });
      state.observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-chat-type','data-direction','data-is-self','data-testid','data-e2e','dir','data-message-id','data-id','data-mid','data-chat-id','data-peer-id','data-conversation-id']});
    }
    return {ok:true,out:!!pick.out};
  }
  if(op==='focus' && composer){
    const targets=editors(),saved=state.reply;
    if(targets.length!==1||!saved||saved.token!==token||targets[0]!==saved.editor||
       saved.peer!==peerOf(targets[0])||saved.heading!==title()||saved.name!==saved.heading?.textContent)return {ok:false};
    const empty=el=>!el.querySelector('img,video,[contenteditable="false"]') &&
      ((el.isContentEditable && !el.textContent.trim()) || (el.tagName==='TEXTAREA' && !el.value && !el.readOnly && !el.disabled));
    if(!empty(targets[0]))return {ok:false};
    targets[0].focus();
    return {ok:document.activeElement===targets[0]&&empty(targets[0])};
  }
  return {ok:false};
}

// Reuse the isolated world's function, never a result or a command from another page.
const installed=new WeakMap();
const install='(globalThis.__htPageAction=(function(isLoginRoute){return '+pageAction.toString()+'})('+require('./login-route').isLoginRoute.toString()+'))';
async function invokePage(wc,command){
  if(wc.assist)return wc.assist(command);
  const page=wc.mainFrame;
  let world=installed.get(wc);
  if(!world){
    world={};
    installed.set(wc,world);
    wc.on('did-navigate',()=>{world={};installed.set(wc,world);});
  }
  const documentState=world;
  const cached=page&&documentState.page===page;
  const fn=cached?'globalThis.__htPageAction?.':install;
  const code=fn+'('+JSON.stringify(command)+')';
  const result=await wc.executeJavaScriptInIsolatedWorld(1007,[{code}]);
  if(wc.isDestroyed()||installed.get(wc)!==documentState||wc.mainFrame!==page)return {ok:false};
  if(!result){
    // A navigation can replace the world before the frame object changes.
    // Never replay a command on the replacement page.
    delete documentState.page;
    return {ok:false};
  }
  if(!cached&&page)documentState.page=page;
  return result;
}

function createAssist({access,manager,registry,translate,local=localTranslate,invoke=invokePage}){
  // Only deterministic offline results. Keep one conversation per view and
  // drop its recent results on navigation, user change, or explicit clear.
  const recent=new WeakMap();
  async function localMessage(wc,scope,next,lang,engine,current){
    const options={background:true,current};
    if(engine!=='offline'||!next.conversation)return local(next.text,lang,engine,undefined,options);
    const partition=JSON.stringify([...scope,next.conversation,lang]);
    let memo=recent.get(wc);
    if(!memo||memo.partition!==partition||memo.page!==wc.mainFrame){
      memo={partition,page:wc.mainFrame,values:new Map()};
      recent.set(wc,memo);
    }
    const key=require('node:crypto').createHash('sha256').update(next.text).digest('hex');
    const hit=memo.values.get(key);
    if(hit)return hit;
    const answer=await local(next.text,lang,engine,undefined,options);
    if(answer?.ok&&answer.text?.length<=2000&&recent.get(wc)===memo){
      if(memo.values.size>=48)memo.values.delete(memo.values.keys().next().value);
      memo.values.set(key,answer);
    }
    return answer;
  }
  const pending=new WeakSet(),pastes=new WeakMap(),checks=new WeakMap();
  const results=new WeakMap(),scans=new WeakMap(),modes=new WeakMap();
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
    if(op==='verify'){
      const draft=results.get(wc);
      if(!identity.local||!draft||draft.page!==page||draft.url!==url||draft.answer!==text||
         !languages.has(lang)||!['local','phrases','offline'].includes(engine)||text.length>4000)
        return {ok:false,error:'请先在当前会话翻译回复，回译上限为 4000 字。'};
      const ticket=Symbol();
      checks.set(wc,ticket);
      const fresh=()=>current()&&checks.get(wc)===ticket&&results.get(wc)===draft;
      try{
        const sameChat=async()=>!draft.context||draft.context===(await invoke(wc,{
          op:'context',token:require('node:crypto').randomUUID(),composer:draft.composer,chatTitle:draft.chatTitle
        })).id;
        if(fresh()&&await sameChat()&&fresh()){
          const answer=await local(text,lang,engine,undefined,{current:fresh});
          if(fresh()&&await sameChat()&&fresh())return answer;
        }
        return {ok:false,error:'会话或草稿已变更，请重新翻译。'};
      }finally{if(checks.get(wc)===ticket)checks.delete(wc);}
    }
    if(op==='paste'){
      if(!identity.local||!languages.has(lang)||!['local','phrases','offline'].includes(engine)||
         typeof text!=='string'||!text.trim()||text.length>4000)
        return {ok:false,error:'仅支持本机翻译，请粘贴 1 至 4000 字。'};
      const ticket=Symbol();
      pastes.set(wc,ticket);
      const fresh=()=>current()&&pastes.get(wc)===ticket;
      try{
        const result=await local(text,lang,engine,undefined,{current:fresh});
        return fresh()?result:{ok:false,error:'已丢弃旧译文。'};
      }finally{if(pastes.get(wc)===ticket)pastes.delete(wc);}
    }
    if(op==='mode'||op==='clear'){
      modes.set(wc,mode);
      if(op==='clear'){pastes.delete(wc);scans.delete(wc);results.delete(wc);recent.delete(wc);}
      return invoke(wc,{op,mode});
    }
    if(op==='scan'){
      const p=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      const paid=!identity.local;
      if(!p?.inbound||!languages.has(lang)||scans.has(wc))return {ok:false};
      if(paid?(engine!=='platform'||p.incoming||request.incoming!==true||!access.can('translate')):!['local','phrases','offline'].includes(engine))return {ok:false};
      const token=require('node:crypto').randomUUID();
      scans.set(wc,token);modes.set(wc,mode);
      try{
        const outbound=request.back===true?p.outbound:null;
        const inbound=[request.incoming===false?null:p.inbound,outbound].filter(Boolean).join(',');
        if(!inbound)return {ok:false};
        const next=await invoke(wc,{op,token,chatTitle:p.chatTitle,inbound,outbound,receiveSelector:p.inbound,sendSelector:p.outbound,groupChat:p.groupChat,directChat:p.directChat,group:request.group!==false,direct:request.direct!==false});
        if(!next.ok||!current()||scans.get(wc)!==token)return {ok:false};
        let answer;
        if(paid){
          if(!next.conversation||!next.messageId){
            await invoke(wc,{op:'retry',token,delay:60000});
            return {ok:false,error:'无法识别会话或消息，未扣费，可手动翻译'};
          }
          const context=()=>invoke(wc,{op:'context',token:require('node:crypto').randomUUID(),composer:p.composer,chatTitle:p.chatTitle});
          const before=await context();
          if(!before?.id||!(await access.authorize('translate')).ok||!current()||scans.get(wc)!==token)return {ok:false};
          if(before.id!==(await context()).id||!current()||scans.get(wc)!==token)return {ok:false};
          const digest=value=>require('node:crypto').createHash('sha256').update(value).digest('hex');
          try{
            answer={ok:true,...await translate({scope:identity.scope,accountId:id,conversationId:digest(next.conversation),
              messageId:digest(next.messageId),purpose:'history',question:next.text,language:lang})};
          }catch{
            if(current()&&scans.get(wc)===token)await invoke(wc,{op:'retry',token,delay:60000});
            return {ok:false,error:'请检查翻译服务和字符余额'};
          }
          if(!current()||scans.get(wc)!==token||before.id!==(await context()).id)return {ok:false};
        }else answer=await localMessage(wc,[identity.scope,id,revision,url],next,lang,engine,()=>current()&&scans.get(wc)===token);
        if(!current()||scans.get(wc)!==token)return {ok:false};
        if(!answer.ok||answer.text===next.text){
          await invoke(wc,{op:'retry',token,delay:engine==='phrases'||answer.ok?300000:10000});
          return {ok:false,skipped:answer.ok,error:answer.error};
        }
        return await invoke(wc,{op:'show',token,text:next.text,translation:answer.text,mode:modes.get(wc),auto:true});
      }finally{if(scans.get(wc)===token)scans.delete(wc);}
    }
    if(op==='pick'){
      const token=require('node:crypto').randomUUID();
      const plugin=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      const selected=await invoke(wc,{op,token,chatTitle:plugin?.chatTitle});
      if(selected.login)return {ok:false,error:'请先在官方页面完成登录并返回会话。'};
      if(!current()||!selected.ok)return {ok:false,error:'请选中一条文字消息，或粘贴到右栏。'};
      return {...selected,token};
    }
    if(op==='insert'){
      const result=results.get(wc), p=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      if(!p?.composer||!result||result.url!==url||result.page!==page||result.answer!==text || !current())
        return {ok:false,error:'请复制译文到当前聊天输入框。'};
      wc.focus();
      const focused=await invoke(wc,{op:'focus',composer:p.composer,chatTitle:p.chatTitle,token:result.token});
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
      const token=require('node:crypto').randomUUID();
      const p=registry.active.find(p=>p.id===registry.groups.get(entry.channel));
      const context=()=>invoke(wc,{op:'context',token:require('node:crypto').randomUUID(),composer:p?.composer,chatTitle:p?.chatTitle});
      const before=p?.chatTitle?await context():null;
      if(!current())return {ok:false,error:'页面已切换'};
      if(request.direction==='out'){
        results.delete(wc);
        if(p?.composer){
          try{await invoke(wc,{op:'snapshot',composer:p.composer,chatTitle:p.chatTitle,token});}catch{/* Copy only. */}
          if(!current())return {ok:false,error:'会话已切换。'};
        }
      }
      if(identity.local)result=await local(text,lang,engine,undefined,{current});
      else{
        if(!access.can('translate')||!(await access.authorize('translate')).ok||!current())return {ok:false,error:'翻译权限已过期'};
        result={ok:true,...await translate({scope:identity.scope,accountId:id,conversationId:before?.id||token,
          purpose:request.retry===true?'manual':'input',messageId:request.token||('draft-'+(before?.id||token)),question:text,language:lang})};
      }
      if((before&&before.id!==(await context()).id)||!current())return {ok:false,error:'会话已切换，已丢弃旧译文。'};
      if(!result.ok)return result;
      if(request.direction==='out')results.set(wc,{url,page,answer:result.text,token,context:before?.id,composer:p?.composer,chatTitle:p?.chatTitle});
      if(request.direction==='in' && typeof request.token==='string'){
        result.inline=(await invoke(wc,{op:'show',token:request.token,mode,text,translation:result.text}).catch(()=>({ok:false}))).ok;
      }
      return current()?result:{ok:false,error:'页面已切换'};
    }finally{pending.delete(wc);}
  };
}
module.exports={createAssist,invokePage};
