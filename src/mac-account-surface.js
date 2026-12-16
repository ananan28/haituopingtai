'use strict';
const {WebContentsView}=require('electron');
const path=require('node:path');

// Only this local, sandboxed surface lives in the host. The remote document
// and its session stay inside the account process.
function surface(win,post,fail){
  let current,release,revision=0,closed=false;
  function create(){
    const child=createView(win,post,fail,()=>++revision);
    current=child;
    return child.ready;
  }
  const ready=Promise.resolve();
  return {ready,layout(rect,visible){
    if(closed)return;
    if(visible){clearTimeout(release);release=null;}
    if(!current&&visible){
      const loading=create(),owner=current;
      loading.then(()=>{if(!closed&&current===owner)owner.layout(owner.bounds,owner.visible);}).catch(()=>{if(!closed&&current===owner)fail();});
    }
    if(!current)return;
    current.visible=visible;current.bounds=rect;
    current.layout(rect,visible);
    if(!visible&&!release)release=setTimeout(()=>{
      current?.close();current=null;release=null;
    },750);
  },frame(msg){if(current)current.frame(msg);else post('ack',{seq:msg.seq});},
  focus(){current?.focus();},
  close(){closed=true;clearTimeout(release);current?.close();current=null;}};
}
function createView(win,post,fail,nextRevision){
  const view=new WebContentsView({webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,
    preload:path.join(__dirname,'mac-account-preload.js')
  }});
  const wc=view.webContents;
  let closed=false,show=false,loaded=false,rect,revision=0,outstanding=0;
  view.setVisible(false);
  win.contentView.addChildView(view);
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  wc.once('render-process-gone',fail);
  wc.once('destroyed',()=>{if(!closed)fail();});
  const trusted=e=>!closed&&e.senderFrame===wc.mainFrame;
  wc.ipc.on('surface:ack',(e,seq)=>{if(trusted(e)){outstanding=0;post('ack',{seq});}});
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
    post('viewport',{width,height,show,revision:(revision=nextRevision())});
  }
  const html='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src data:; style-src &#39;unsafe-inline&#39;"><style>body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}textarea{position:fixed;opacity:0;left:0;top:0;width:1px;height:1px;pointer-events:none}</style><canvas></canvas><textarea spellcheck="false" autocomplete="off"></textarea>';
  const ready=wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html)).then(()=>{loaded=true;});
  function frame(msg){
    if(closed)return;
    if(!show||msg.revision!==revision)return post('ack',{seq:msg.seq});
    outstanding=msg.seq;wc.send('surface:frame',msg);
  }
  wc.ipc.on('surface:painted',(e,rev)=>{
    if(trusted(e)&&show&&rev===revision&&!view.getVisible())view.setVisible(true);
  });
  function close(){
    if(closed)return;
    closed=true;
    if(outstanding)post('ack',{seq:outstanding});
    if(!win.isDestroyed())win.contentView.removeChildView(view);
    if(!wc.isDestroyed())wc.close();
  }
  return {ready,layout,frame,close,focus:()=>{if(show&&!closed)wc.focus();}};
}
module.exports={surface};
