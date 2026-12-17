'use strict';
const {ipcMain}=require('electron');
const {EventEmitter}=require('node:events');
const {accountAllowed}=require('../../src/channel-identity');
const {connect}=require('./bridge');
const key='local:line-1';
let current;
function destroyAll(){
  const session=current;
  if(!session)return;
  current=null;
  session.untrack();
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
      const s=current={wc,visible:false,rect:null};
      // Only user-provided text in the translation panel. Never read the desktop UI.
      Object.assign(wc,{mainFrame:{},getURL:()=>'local:line',isDestroyed:()=>current!==s,
        assist:async()=>({ok:false})});
      s.untrack=manager.track('line',key,destroyAll);
      manager.attach('line',key,{webContents:wc,getVisible:()=>s.visible});
    }
    return {ok:true,windows:process.platform==='win32',connected:!!current.attached};
  });
  function layout(){
    if(current?.rect)current.bridge?.layout(current.rect,current.visible);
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
  handle('refresh',async win=>{
    const s=current;
    if(!s||!s.visible||!s.rect||process.platform!=='win32')return {ok:false};
    if(s.bridge){await s.bridge.close();return {ok:true,connected:false};}
    const bridge=s.bridge=connect(win,()=>{
      win.removeListener('close',detach);
      s.bridge=null;s.attached=false;
      if(current===s&&!win.isDestroyed())win.webContents.send('line:gone',key);
    });
    function detach(event){
      if(event.defaultPrevented)return;
      event.preventDefault();
      bridge.close().then(()=>{if(!win.isDestroyed())win.close();});
    }
    win.on('close',detach);
    const result=await bridge.ready;
    if(!result.ok)return result;
    if(current!==s||s.bridge!==bridge||!s.visible||!s.rect){
      await bridge.close();
      return {ok:false,error:'连接已取消，请在 LINE 账号页重试。'};
    }
    s.attached=true;layout();
    return {ok:true,connected:true};
  });
  handle('sleep',destroyAll);
  handle('destroyAll',destroyAll);
}
module.exports={init,destroyAll};
