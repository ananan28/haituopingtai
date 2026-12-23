'use strict';
const {app}=require('electron');
const {spawn}=require('node:child_process');
const {EventEmitter}=require('node:events');
const fs=require('node:fs'),path=require('node:path');
const {instanceRoot}=require('./browser-mode');
function accountBrowser({win,scope,accountId,channel,report,helper,entryFile}){
  const root=instanceRoot(app.getPath('userData'),scope,channel,accountId);
  fs.mkdirSync(root,{recursive:true});
  const args=entryFile?[entryFile]:app.isPackaged?[]:[app.getAppPath()];
  const child=spawn(process.execPath,[...args,'--haituo-account-browser','--user-data-dir='+root],{
    windowsHide:true,stdio:['ignore','ignore','ignore','ipc']
  });
  const wc=new EventEmitter(),pending=new Map();
  let surface,native,attached=false,visible=false,disposed=false,serial=0,epoch=0;
  let rect,lastVisible,host='',failed=false;
  const timeout=setTimeout(()=>close(true),145000);
  function close(crashed=false){
    if(disposed)return;
    disposed=true;clearTimeout(timeout);
    surface?.close();
    native?.close();
    for(const p of pending.values())p.reject(Error('Account closed'));
    pending.clear();
    if(child.connected)child.send({op:'close'},()=>{});
    if(child.exitCode===null)setTimeout(()=>{if(child.exitCode===null)child.kill();},3000).unref();
    wc.emit('destroyed');
    if(crashed)report('did-fail-load',{desc:'独立账号进程已停止，请刷新'});
  }
  function post(op,data={}){
    if(disposed||!child.connected)return;
    child.send({op,epoch,...data},error=>{if(error)close(true);});
  }
  function request(op,data){
    if(disposed)return Promise.reject(Error('Account unavailable'));
    const id=++serial;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('Account timed out'));},15000);
      pending.set(id,{op,resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
      post(op,{...data,id});
    });
  }
  function layout(){
    if(!attached||!rect||disposed)return;
    if(lastVisible!==visible){lastVisible=visible;post('activity',{visible});}
    if(surface)return surface.layout(rect,visible);
    const {x,y,width,height}=rect;
    native.layout([x,y,width,height,Number(visible)]);
  }
  child.once('exit',()=>close(true));child.once('error',()=>close(true));
  child.on('message',msg=>{
    if(disposed)return;
    if(msg.id){
      const p=pending.get(msg.id);pending.delete(msg.id);
      if(p)msg.failed?p.reject(Error('Account changed')):p.resolve(msg.result);
      return;
    }
    if(msg.type==='frame'&&surface)return surface.frame(msg);
    if(msg.type==='surface'&&process.platform==='darwin'&&!surface){
      try{
        surface=require('./mac-account-surface').surface(win,post,()=>close(true));
        surface.ready.then(()=>{
          if(disposed)return;
          clearTimeout(timeout);attached=true;layout();post('home');
        }).catch(()=>close(true));
      }catch{close(true);}
    }else if(msg.type==='window'&&process.platform==='win32'&&!native){
      native=require('./window-broker').attach(win,helper,msg.handle,child.pid,()=>{
        if(disposed||attached)return;
        clearTimeout(timeout);attached=true;layout();post('home');
      },()=>close(true));
    }else if(msg.type==='navigation'){
      epoch=msg.epoch;wc.mainFrame={};
      for(const [id,p] of pending){
        if(p.op==='pid')continue;
        pending.delete(id);
        p.reject(Error('Account page changed'));
      }
    }else if(msg.type==='page-response'){
      host=msg.host;failed=false;report(msg.type,{host});
    }else if(msg.type==='did-fail-load'){
      failed=true;report(msg.type,{desc:'请检查网络后刷新'});
    }else if(msg.type==='navigation-blocked'||(msg.type==='did-finish-load'&&!failed))report(msg.type,{login:msg.login===true});
  });
  Object.assign(wc,{
    isDestroyed:()=>disposed,mainFrame:{},getURL:()=>host+'#'+epoch,
    assist:command=>request('assist',{command}),focus(){surface?.focus();},
    insertText:text=>request('insert',{text}),send(){},
    close:()=>close(),reload:()=>post('reload'),loadURL:async url=>{
      failed=false;
      const login=require('./plugin-registry').web.get(channel)?.loginUrl;
      post('home',{login:!!login&&url===login});
    }
  });
  post('open',{channel,accountId});
  return {webContents:wc,setBounds:r=>{rect=r;layout();},setVisible:v=>{visible=!!v;layout();},
    getVisible:()=>visible&&attached&&!disposed,pids:()=>request('pid'),browserPid:child.pid};
}
function component(){
  if(!app.commandLine.hasSwitch('isolated-accounts'))return null;
  if(process.platform==='darwin')return 'offscreen';
  if(process.platform!=='win32')return null;
  const file=app.isPackaged?path.join(process.resourcesPath,'AccountWindow.exe'):path.join(__dirname,'../dist/AccountWindow.exe');
  if(!fs.existsSync(file))throw Error('Missing account browser component');
  return file;
}
module.exports={accountBrowser,component};
