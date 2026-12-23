(()=>{
  'use strict';
  const api=window.haituo.adapters.line;
  let active;
  function teardown(){
    if(!active)return;
    const {watch,resize,id}=active;
    active.stop();active=null;
    watch.disconnect();resize.disconnect();
    api.setVisible(id,false);
  }
  function destroy(id){teardown();api.sleep(id);}
  function integratedView(host,acc,auto,hint){
    const box=document.createElement('div');
    box.className='line-workspace';
    box.innerHTML=`<nav aria-label="LINE 会话"></nav>
      <section><strong class="line-peer"></strong><div class="line-history"></div>
      <div class="line-preview" hidden><span dir="auto"></span><button type="button" class="hp-ghost">采用译文</button></div>
      <div class="line-editor"><textarea rows="2" maxlength="4000" placeholder="输入回复或粘贴核对后的译文"></textarea>
      <button type="button" class="hp-primary" disabled>发送</button></div>
      <small role="status"></small></section>`;
    host.append(box);
    const list=box.querySelector('nav'),history=box.querySelector('.line-history'),peerLabel=box.querySelector('strong');
    const input=box.querySelector('textarea'),send=box.querySelector('.line-editor button'),status=box.querySelector('small');
    const preview=box.querySelector('.line-preview'),translation=preview.querySelector('span');
    let previewSeq=0,previewTimer,composing=false,previewKey='';
    const previewSettings=()=>{const p=ChatPanel.preferences(acc);return JSON.stringify([p.out,p.engine,p.back,p.preview]);};
    function resetPreview(){
      clearTimeout(previewTimer);previewSeq++;preview.hidden=true;translation.textContent='';previewKey='';
    }
    function onDraft(){
      resetPreview();refreshButton();
      const p=ChatPanel.preferences(acc),text=input.value,seq=previewSeq;
      if(!text.trim()||!canSend||!running||action||composing||!p.preview||p.back===false||!['offline','phrases'].includes(p.engine))return;
      previewKey=previewSettings();
      previewTimer=setTimeout(async()=>{
        const r=await api.workspace(acc.id,{op:'preview',text,peer,title,lang:p.out,engine:p.engine}).catch(()=>null);
        if(seq!==previewSeq||text!==input.value||previewKey!==previewSettings()||!r?.ok||r.text===text||r.text.length>4000)return;
        translation.textContent=r.text;preview.hidden=false;
      },260);
    }
    preview.querySelector('button').onclick=()=>{
      if(preview.hidden||!canSend||action||previewKey!==previewSettings())return;
      input.value=translation.textContent;resetPreview();refreshButton();input.focus();
    };
    const drafts=new Map();
    let peer='',title='',running=false,epoch=0,timer,busy=false,rendered='',contacts='',canSend=false,action=false;
    function refreshButton(){
      send.disabled=action||!canSend||!peer||!input.value.trim();
      input.disabled=action||!canSend;
    }
    function changePeer(key,name){
      if(peer===key&&name===title)return;
      if(peer){
        const key=JSON.stringify([peer,title]);
        drafts.delete(key);
        if(input.value)drafts.set(key,input.value);
        if(drafts.size>20)drafts.delete(drafts.keys().next().value);
      }
      resetPreview();peer=key;title=name;
      peerLabel.textContent=title||'当前聊天';
      input.value=peer?drafts.get(JSON.stringify([peer,title]))||'':'';
      rendered='';status.textContent='';
    }
    const error={draft:'请检查官方输入框是否已有草稿。',review:'已停止发送，请断开后在 LINE 中核对草稿。',changed:'会话已变化，请重新选择。',unavailable:'无法确认结果，请断开并检查 LINE。'};
    async function act(cmd){
      if(action||!running)return;
      const stamp=++epoch;
      clearTimeout(timer);resetPreview();action=true;refreshButton();
      status.textContent=cmd.op==='send'?'正在请求 LINE 发送…':'正在切换会话…';
      while(busy&&stamp===epoch)await new Promise(resolve=>setTimeout(resolve,30));
      if(!running||stamp!==epoch)return;
      const r=await api.workspace(acc.id,cmd).catch(()=>({error:'unavailable'}));
      if(stamp!==epoch)return;
      if(r.ok&&cmd.op==='send'){
        drafts.delete(JSON.stringify([peer,title]));input.value='';
        status.textContent='已点击 LINE 发送，请在会话中核实。';
      }else status.textContent=r.ok?'':error[r.error]||'操作未确认，请检查 LINE。';
      action=false;canSend=false;refreshButton();schedule(250);
    }
    input.oninput=onDraft;
    input.oncompositionstart=()=>{composing=true;resetPreview();};
    input.oncompositionend=()=>{composing=false;onDraft();};
    send.onclick=e=>{
      if(!e.isTrusted||send.disabled)return;
      act({op:'send',peer,title,text:input.value});
    };
    function draw(data,prefs){
      changePeer(data.peer,data.title);
      canSend=data.canSend===true&&!!peer&&!!title;refreshButton();
      if(!canSend||(previewKey&&previewKey!==previewSettings()))resetPreview();
      const signature=JSON.stringify(data.contacts);
      if(contacts!==signature){
        contacts=signature;list.replaceChildren();
        for(const c of data.contacts){
          const b=document.createElement('button');
          b.type='button';b.textContent=c.name;b.title=c.name;
          b.setAttribute('aria-current',String(c.selected));
          b.onclick=()=>{if(!c.selected)act({op:'choose',peer:c.key,title:c.name});};
          list.append(b);
        }
        if(!data.contacts.length)list.textContent='暂无可识别会话';
      }
      hint.textContent=data.unsupported?'请切换到离线中英翻译或内置短语。':canSend?
        '仅显示客户端提供的消息。发送前请核对会话。':'未能唯一确认收件人、输入框或发送按钮，当前只读。';
      const sig=JSON.stringify([data.rows,prefs.mode,auto.checked]);
      if(sig===rendered)return;
      const follow=!rendered||history.scrollHeight-history.scrollTop-history.clientHeight<50;
      rendered=sig;history.replaceChildren();
      for(const row of data.rows){
        const bubble=document.createElement('article');
        bubble.className=row.out?'line-mine':'line-theirs';
        const translated=auto.checked&&row.translation;
        const append=(s,tag)=>{const p=document.createElement(tag);p.textContent=s;p.dir='auto';bubble.append(p);};
        if(row.out||!translated||prefs.mode!=='translation')append(row.text,'p');
        if(translated)append((row.out?'回译 · ':'')+translated,'div');
        history.append(bubble);
      }
      if(!data.rows.length)history.textContent='暂无可读取的文字消息。可断开后选择窗口贴合。';
      if(follow)history.scrollTop=history.scrollHeight;
    }
    function schedule(ms){clearTimeout(timer);if(running)timer=setTimeout(tick,ms);}
    async function tick(){
      if(!running||action)return;
      if(busy)return schedule(120);
      const stamp=epoch;
      const {lang,engine,back}=ChatPanel.preferences(acc);
      busy=true;
      const data=await api.workspace(acc.id,{op:'view',auto:auto.checked,lang,engine,back:back!==false}).catch(()=>({error:'unavailable'}));
      busy=false;
      if(stamp!==epoch||!running)return;
      const prefs=ChatPanel.preferences(acc);
      if(!data.error&&data.rows&&prefs.lang===lang&&prefs.engine===engine)draw(data,prefs);
      else if(data.error!=='busy'){
        canSend=false;refreshButton();history.replaceChildren();list.replaceChildren();rendered=contacts='';
        hint.textContent='等待 LINE 提供可读取的聊天内容…';
      }
      schedule(800);
    }
    return {
      toggle(){if(action)return;epoch++;rendered='';history.replaceChildren();schedule(0);},
      visible(on){
        if(on===running)return;
        running=on;
        if(on)schedule(0);
        else{
          resetPreview();epoch++;clearTimeout(timer);action=false;canSend=false;refreshButton();
          list.replaceChildren();history.replaceChildren();contacts=rendered='';
          api.workspace(acc.id,{op:'stop'}).catch(()=>{});
        }
      },
      destroy(){this.visible(false);drafts.clear();box.remove();}
    };
  }
  function build(acc,isValid,actions){
    teardown();
    const root=document.createElement('div');
    root.className='em webch-embed';
    root.innerHTML=`<header class="em-head"><strong>LINE · 个人版</strong>
      <select id="line-mode" class="fx-select" aria-label="LINE 显示方式" hidden><option value="integrated">单窗口聊天</option><option value="dock">窗口贴合</option><option value="login">官方登录</option></select>
      <button id="line-connect" class="hp-ghost" type="button" disabled hidden>连接已打开的 LINE</button><button type="button" id="line-finish" class="hp-primary" hidden>已登录，进入聊天</button></header>
      <div class="webch-host"><div class="webch-loading">
      <strong>LINE 桌面版</strong><p role="status"></p>
      <p>可在右栏粘贴文字翻译，核对后复制到 LINE 手动发送。</p></div></div>
      <footer class="line-captions">
        <label><input type="checkbox" disabled> 本机自动翻译</label>
        <div><small>开启后通过辅助功能读取聊天区左侧最新可见文字。请在登录完成后开启。</small>
        <p class="line-source" dir="auto"></p><p class="line-answer" dir="auto" role="status"></p></div>
      </footer>`;
    const host=root.querySelector('.webch-host'),note=root.querySelector('[role=status]'),button=root.querySelector('button');
    const id=acc.id,auto=root.querySelector('input'),hint=root.querySelector('small');
    const source=root.querySelector('.line-source'),answer=root.querySelector('.line-answer');
    const finish=root.querySelector('#line-finish');
    let mac=false;
    const mode=root.querySelector('#line-mode'),loading=root.querySelector('.webch-loading');
    let workspace;
    let generation=0,timer,showing=false;
    function stop(){
      generation++;clearTimeout(timer);auto.checked=false;
      source.textContent=answer.textContent='';
      hint.hidden=false;
      api.caption(id,{active:false}).catch(()=>{});
    }
    auto.onchange=()=>{
      if(workspace)return workspace.toggle();
      if(!auto.checked)return stop();
      const stamp=++generation;
      const valid=()=>active?.root===root&&root.isConnected&&stamp===generation&&showing&&auto.checked;
      hint.hidden=true;
      let unchanged=0;
      answer.textContent='正在识别可见文字…';
      async function poll(){
        if(!valid())return;
        const {lang,engine}=ChatPanel.preferences(acc);
        const r=await api.caption(id,{active:true,lang,engine}).catch(()=>({error:'连接失败，请重新连接。'}));
        if(!valid())return;
        const prefs=ChatPanel.preferences(acc);
        if(lang===prefs.lang&&engine===prefs.engine){
          const raw=prefs.mode==='translation'&&r.translation?'':r.source||'';
          const translated=r.translation||r.error||'没有识别到可翻译的文字，可在右栏粘贴来信。';
          unchanged=raw===source.textContent&&translated===answer.textContent?unchanged+1:0;
          if(raw!==source.textContent)source.textContent=raw;
          if(translated!==answer.textContent)answer.textContent=translated;
        }else source.textContent=answer.textContent='';
        timer=setTimeout(poll,unchanged<3?550:unchanged<10?1000:1500);
      }
      poll();
    };
    function layout(){
      if(active?.root!==root||!root.isConnected)return;
      const {x,y,width,height}=host.getBoundingClientRect();
      const visible=width>1&&height>1&&!document.querySelector('.modal-backdrop:not([hidden]),#context-menu:not([hidden]),#user-menu:not([hidden]),#fx-manager:not([hidden]),#shot-studio:not([hidden])');
      showing=visible;
      if(!visible&&auto.checked)stop();
      if(visible)api.setBounds(id,{x,y,width,height});
      api.setVisible(id,visible);
      workspace?.visible(visible);
    }
    const watch=new MutationObserver(layout),resize=new ResizeObserver(layout);
    function show(connected,msg,integrated,login){
      finish.hidden=!(connected&&login);
      mode.disabled=!!connected;
      workspace?.destroy();workspace=null;
      loading.hidden=!!(connected&&integrated);
      if(connected&&integrated){
        mode.value='integrated';hint.hidden=false;
        workspace=integratedView(host,acc,auto,hint);
        workspace.visible(showing);
      }else hint.textContent='开启后读取聊天区左侧最新可见文字。请在登录完成后开启。';
      if(connected&&login){
        mode.value='login';
        hint.textContent='请在官方 LINE 窗口扫码或登录。登录期间不读取聊天文字。';
      }
      auto.disabled=!connected||!!login;
      if(!connected&&auto.checked)stop();
      button.textContent=connected?'断开并还原窗口':'连接已打开的 LINE';
      note.textContent=msg||'打开一个普通大小的官方 LINE 窗口后点击连接。仅支持当前桌面账号，断开会还原原窗口。';
    }
    active={root,id,watch,resize,show,stop(){workspace?.destroy();stop();}};
    api.open(id).then(r=>{
      if(active?.root!==root)return;
      if(!r?.ok){note.textContent='请在本机模式下启用此插件。';return;}
      mac=!!r.mac;
      mode.hidden=!r.supported;
      if(!mac){
        mode.querySelector('option[value=integrated]').remove();
        mode.querySelector('option[value=dock]').textContent='连接聊天';
      }
      mode.onchange=()=>{
        note.textContent=mode.value==='login'?'请先打开官方 LINE 登录窗口，再点击连接。扫码和账号验证均在官方客户端中完成。':
          mode.value==='integrated'?'打开聊天后连接，将隐藏官方窗口并读取可访问的文字。':'使用官方客户端当前窗口，断开后还原。';
      };
      if(r.connected&&!r.integrated)mode.value='dock';
      show(r.connected,r.mac?'单窗口模式将隐藏官方窗口，读取可访问的会话名称和消息，在海拓内显示。请先登录并打开聊天。需要辅助功能权限。':r.supported?'':'当前系统仅支持右栏手动翻译，暂不支持桌面窗口连接。',r.integrated,r.login);
      button.hidden=!r.supported;button.disabled=false;
      watch.observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
      resize.observe(host);layout();
    });
    finish.onclick=async()=>{
      if(finish.hidden||button.disabled)return;
      finish.disabled=button.disabled=true;
      try{
        const closed=await api.refresh(id,'disconnect');
        if(!closed.ok||closed.connected||!isValid()||active?.root!==root)return;
        mode.value=mac?'integrated':'dock';
        const r=await api.refresh(id,mode.value);
        if(active?.root===root)show(r.connected,r.error,r.integrated,r.login);
      }catch{show(false,'请在官方 LINE 完成登录后重新连接。');}
      finally{finish.disabled=button.disabled=false;}
    };
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const r=await api.refresh(id,mode.hidden?'dock':mode.value);
        show(r?.connected,r?.ok?'':r?.error||'连接失败，请确认窗口状态。',r?.integrated,r?.login);
      }catch{show(false,'桌面连接不可用。');}
      finally{button.disabled=false;}
    };
    return root;
  }
  api.onGone(id=>{if(active?.id===id)active.show(false);});
  pluginViews.set('line',{supports:a=>a?.local&&a.id==='local:line-1'&&pluginReady.has('line'),build,onBeforeRender:teardown,destroy,destroyAll:()=>destroy('local:line-1')});
})();
