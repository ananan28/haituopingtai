'use strict';
const {WebContentsView}=require('electron');
const path=require('node:path');

// Only this local, sandboxed surface lives in the host. The remote document
// and its session stay inside the account process.
function surface(win,post,fail){
  const view=new WebContentsView({webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,
    preload:path.join(__dirname,'mac-account-preload.js')
  }});
  const wc=view.webContents;
  let closed=false,show=false,loaded=false,rect,revision=0;
  view.setVisible(false);
  win.contentView.addChildView(view);
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  wc.once('render-process-gone',fail);
  wc.once('destroyed',()=>{if(!closed)fail();});
  const trusted=e=>!closed&&e.senderFrame===wc.mainFrame;
  wc.ipc.on('surface:ack',(e,seq)=>{if(trusted(e))post('ack',{seq});});
  wc.ipc.on('surface:input',(e,rev,input)=>{
    if(!trusted(e)||!show||rev!==revision||!input)return;
    post('input',{input,revision});
  });
  function layout(bounds,visible){
    if(closed||!loaded||!bounds)return;
    const {x,y,width,height}=bounds;
    const next=!!visible&&width>0&&height>0;
    if(next===show&&rect&&rect.width===width&&rect.height===height){
      if(show&&(rect.x!==x||rect.y!==y))view.setBounds(bounds);
      rect={x,y,width,height};return;
    }
    rect={x,y,width,height};show=next;
    view.setVisible(false);
    if(show)view.setBounds(rect);
    post('viewport',{width,height,show,revision:++revision});
  }
  const html='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src data:; style-src &#39;unsafe-inline&#39;"><style>body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}textarea{position:fixed;opacity:0;left:0;top:0;width:1px;height:1px;pointer-events:none}</style><canvas></canvas><textarea spellcheck="false" autocomplete="off"></textarea>';
  const ready=wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html)).then(()=>{loaded=true;});
  function frame(msg){
    if(closed)return;
    if(!show||msg.revision!==revision)return post('ack',{seq:msg.seq});
    wc.send('surface:frame',msg);
  }
  wc.ipc.on('surface:painted',(e,rev)=>{
    if(trusted(e)&&show&&rev===revision&&!view.getVisible())view.setVisible(true);
  });
  function close(){
    if(closed)return;
    closed=true;
    if(!win.isDestroyed())win.contentView.removeChildView(view);
    if(!wc.isDestroyed())wc.close();
  }
  return {ready,layout,frame,close,focus:()=>{if(show&&!closed)wc.focus();}};
}
module.exports={surface};
