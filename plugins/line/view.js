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
  function build(acc,isValid,actions){
    teardown();
    const root=document.createElement('div');
    root.className='em webch-embed';
    root.innerHTML=`<header class="em-head"><strong>LINE · 个人版</strong>
      <button id="line-connect" class="hp-ghost" type="button" disabled hidden>连接已打开的 LINE</button></header>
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
    let generation=0,timer,showing=false;
    function stop(){
      generation++;clearTimeout(timer);auto.checked=false;
      source.textContent=answer.textContent='';
      hint.hidden=false;
      api.caption(id,{active:false}).catch(()=>{});
    }
    auto.onchange=()=>{
      if(!auto.checked)return stop();
      const stamp=++generation;
      const valid=()=>active?.root===root&&root.isConnected&&stamp===generation&&showing&&auto.checked;
      hint.hidden=true;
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
          if(raw!==source.textContent)source.textContent=raw;
          if(translated!==answer.textContent)answer.textContent=translated;
        }else source.textContent=answer.textContent='';
        timer=setTimeout(poll,1050);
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
    }
    const watch=new MutationObserver(layout),resize=new ResizeObserver(layout);
    function show(connected,msg){
      auto.disabled=!connected;
      if(!connected&&auto.checked)stop();
      button.textContent=connected?'断开并还原窗口':'连接已打开的 LINE';
      note.textContent=msg||'打开一个普通大小的官方 LINE 窗口后点击连接。仅支持当前桌面账号，断开会还原原窗口。';
    }
    active={root,id,watch,resize,show,stop};
    api.open(id).then(r=>{
      if(active?.root!==root)return;
      if(!r?.ok){note.textContent='请在本机模式下启用此插件。';return;}
      show(r.connected,r.mac?'Mac 贴合模式需要辅助功能权限。请保留一个普通大小的 LINE 主窗口，断开时会还原位置。':r.supported?'':'当前系统仅支持右栏手动翻译。');
      button.hidden=!r.supported;button.disabled=false;
      watch.observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
      resize.observe(host);layout();
    });
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const r=await api.refresh(id);
        show(r?.connected,r?.ok?'':r?.error||'连接失败，请确认窗口状态。');
      }catch{show(false,'桌面连接不可用。');}
      finally{button.disabled=false;}
    };
    return root;
  }
  api.onGone(id=>{if(active?.id===id)active.show(false);});
  pluginViews.set('line',{supports:a=>a?.local&&a.id==='local:line-1'&&pluginReady.has('line'),build,onBeforeRender:teardown,destroy,destroyAll:()=>destroy('local:line-1')});
})();
