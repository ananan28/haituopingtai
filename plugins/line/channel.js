'use strict';
const {ipcMain}=require('electron');
const {EventEmitter}=require('node:events');
const {accountAllowed}=require('../../src/channel-identity');
const {connect}=require('./bridge');
const {captions}=require('./captions');
const {workspace}=require('./workspace');
const supported=['win32','darwin'].includes(process.platform);
const key='local:line-1';
let current;
function destroyAll(){
  const session=current;
  if(!session)return;
  current=null;
  session.captions.reset();session.workspace.reset();session.untrack();
  session.wc.emit('destroyed');
  return session.bridge?.close();
}
function init({manager,enabled,getMainWindow}){
  const access=require('../../runtime-access');
  function handle(method,fn){
    ipcMain.handle('line:'+method,(event,id,...args)=>{
      const win=getMainWindow(),identity=access.current();
      if(!win||win.isDestroyed()||event.sender!==win.webContents||!access.trusted(event)||
         !enabled()||!manager.allows('line')||!identity?.local||!access.can('account')||
         id!==key||!accountAllowed(identity,id))return {ok:false};
      return fn(win,...args);
    });
  }
  handle('open',win=>{
    if(!current){
      const wc=new EventEmitter();
      const s=current={wc,visible:false,rect:null,captions:captions(),workspace:workspace()};
      // The draft panel has no access to the native application. Captions have a separate opt-in.
      Object.assign(wc,{mainFrame:{},getURL:()=>'local:line',isDestroyed:()=>current!==s,
        assist:async()=>({ok:false})});
      s.untrack=manager.track('line',key,destroyAll);
      manager.attach('line',key,{webContents:wc,getVisible:()=>s.visible});
    }
    return {ok:true,supported,login:!!current.login,mac:process.platform==='darwin',integrated:!!current.bridge?.integrated,connected:!!current.attached};
  });
  function shown(win){
    return win&&!win.isDestroyed()&&win.isVisible()&&!win.isMinimized();
  }
  function layout(){
    if(!current?.rect)return;
    const visible=current.visible&&shown(getMainWindow());
    if(!visible){current.captions.reset();current.workspace.reset();}
    current.bridge?.layout(current.rect,visible);
  }
  handle('setBounds',(win,r)=>{
    if(!current||!r)return;
    const rect=[r.x,r.y,r.width,r.height].map(n=>Math.round(n));
    const [x,y,w,h]=rect,[width,height]=win.getContentSize();
    if(!rect.every(Number.isFinite)||x<0||y<0||w<2||h<2||x+w>width+2||y+h>height+2){
      current.bridge?.layout([0,0,1,1],false);current.rect=null;return;
    }
    current.rect=rect;layout();
  });
  handle('setVisible',(win,visible)=>{
    if(!current)return;
    current.visible=visible===true;
    if(!current.visible&&!current.attached)current.bridge?.close();
    layout();
    manager.background('line',key,!current.visible);
  });
  handle('workspace',async(win,opts)=>{
    const s=current,bridge=s?.bridge,revision=access.revision();
    if(!bridge?.integrated)return {error:'unavailable'};
    const valid=()=>current===s&&s.bridge===bridge&&s.attached&&s.rect&&s.visible&&shown(win)&&
      enabled()&&manager.allows('line')&&access.revision()===revision&&access.can('basic-translate');
    return s.workspace.handle(bridge,opts,valid);
  });
  handle('caption',async(win,opts)=>{
    const s=current,bridge=s?.bridge;
    if(!s||s.login||bridge?.integrated)return {};
    if(opts?.active!==true){s.captions.reset();return {};}
    const revision=access.revision();
    const valid=()=>current===s&&s.bridge===bridge&&s.attached&&s.rect&&s.visible&&shown(win)&&
      enabled()&&manager.allows('line')&&access.revision()===revision&&access.can('basic-translate');
    try{return await s.captions.poll(bridge,opts.lang,opts.engine,valid);}
    catch{s.captions.reset();return {error:'读取暂停，请检查 LINE 连接。'};}
  });
  handle('refresh',async (win,mode)=>{
    const s=current;
    if(!s||!s.visible||!s.rect||!supported)return {ok:false};
    if(s.bridge){await s.bridge.close();return {ok:true,connected:false};}
    if(mode==='disconnect')return {ok:true,connected:false};
    s.login=mode==='login';
    const events=['move','resize','hide','show','restore','minimize'];
    let scheduled;
    function follow(){
      if(current!==s)return;
      if(!shown(win)){clearTimeout(scheduled);scheduled=null;layout();return;}
      if(!scheduled)scheduled=setTimeout(()=>{scheduled=null;if(current===s)layout();},32);
    }
    function raise(){if(s.visible&&s.rect&&current===s&&shown(win))s.bridge?.raise();}
    const bridge=s.bridge=connect(win,()=>{
      clearTimeout(scheduled);
      for(const event of events)win.removeListener(event,follow);
      win.removeListener('focus',raise);s.captions.reset();s.workspace.reset();
      win.removeListener('close',detach);
      s.bridge=null;s.attached=false;s.login=false;
      if(current===s&&!win.isDestroyed())win.webContents.send('line:gone',key);
    },process.platform==='darwin'&&mode==='integrated');
    function detach(event){
      if(event.defaultPrevented)return;
      event.preventDefault();
      bridge.close().then(()=>{if(!win.isDestroyed())win.close();});
    }
    win.on('close',detach);
    for(const event of events)win.on(event,follow);
    win.on('focus',raise);
    const result=await bridge.ready;
    if(!result.ok)return result;
    if(current!==s||s.bridge!==bridge||!s.visible||!s.rect){
      await bridge.close();
      return {ok:false,error:'连接已取消，请在 LINE 账号页重试。'};
    }
    s.attached=true;layout();
    return {ok:true,connected:true,login:s.login,integrated:bridge.integrated};
  });
  handle('sleep',destroyAll);
  handle('destroyAll',destroyAll);
}
module.exports={init,destroyAll};
