(()=>{
  'use strict';
  const api=window.haituo.adapters.line;
  let active;
  function teardown(){
    if(!active)return;
    const {watch,resize,id}=active;
    active=null;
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
      <footer class="webch-bar">使用官方客户端当前账号 · 不读取聊天记录 · 仅手动翻译</footer>`;
    const host=root.querySelector('.webch-host'),note=root.querySelector('[role=status]'),button=root.querySelector('button');
    const id=acc.id;
    function layout(){
      if(active?.root!==root||!root.isConnected)return;
      const {x,y,width,height}=host.getBoundingClientRect();
      const visible=width>1&&height>1&&!document.querySelector('.modal-backdrop:not([hidden]),#context-menu:not([hidden]),#user-menu:not([hidden]),#fx-manager:not([hidden]),#shot-studio:not([hidden])');
      if(visible)api.setBounds(id,{x,y,width,height});
      api.setVisible(id,visible);
    }
    const watch=new MutationObserver(layout),resize=new ResizeObserver(layout);
    function show(connected,msg){
      button.textContent=connected?'断开并还原窗口':'连接已打开的 LINE';
      note.textContent=msg||'打开一个普通大小的官方 LINE 窗口后点击连接。仅支持当前桌面账号，断开会还原原窗口。';
    }
    active={root,id,watch,resize,show};
    api.open(id).then(r=>{
      if(active?.root!==root)return;
      if(!r?.ok){note.textContent='请在本机模式下启用此插件。';return;}
      show(r.connected,r.windows?'':'当前系统仅支持右栏手动翻译，暂不支持桌面窗口连接。');
      button.hidden=!r.windows;button.disabled=false;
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
