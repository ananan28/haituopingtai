'use strict';
// Dedicated Electron browser process. No backend credentials, host IPC or window menus.
const {app,BrowserWindow}=require('electron');
const {invokePage}=require('./chat-assist');
const registry=require('./plugin-registry');
const {web}=registry;
const send=data=>{if(process.connected)process.send(data);};
const quit=()=>app.exit(0);
if(!process.send)process.exit(1);
process.once('disconnect',quit);
const offscreen=process.platform==='darwin';
if(offscreen)app.dock.hide();
let win,wc,config,native,paint,epoch=0;
const allowed=value=>{
  try{
    if(native)return value===native.url;
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&config.hosts.includes(u.hostname);
  }catch{return false;}
};
async function open(channel,accountId){
  config=web.get(channel);
  await app.whenReady();
  if(offscreen)app.setActivationPolicy('prohibited');
  if(!config){
    const plugin=registry.active.find(p=>p.kind==='native'&&p.id===channel&&p.local?.some(a=>a.id===accountId));
    if(!plugin)throw Error();
    native=await require(require('node:path').join(registry.root,plugin.id,'browser.js'))(accountId);
    config=native;
  }
  win=new BrowserWindow({show:false,frame:false,skipTaskbar:true,width:800,height:600,webPreferences:{
    sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true,backgroundThrottling:false,...native?.webPreferences,offscreen
  }});
  win.removeMenu();
  wc=win.webContents;
  native?.bind(wc,quit);
  const ua=wc.getUserAgent();
  if(/[^\x20-\x7e]/.test(ua))wc.setUserAgent(ua.replace(/[^\x20-\x7e]+/g,'Haituo'));
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  for(const name of ['will-navigate','will-redirect'])wc.on(name,(event,url)=>{
    if(event.isMainFrame===false||allowed(event.url||url))return;
    event.preventDefault();send({type:'navigation-blocked'});
  });
  wc.on('render-process-gone',quit);
  wc.on('did-start-navigation',event=>{if(event.isMainFrame!==false)send({type:'navigation',epoch:++epoch});});
  wc.on('did-navigate',(_e,url,status)=>{
    if(!allowed(url)||status>=400)return send({type:'did-fail-load'});
    send({type:'page-response',host:new URL(url).hostname});
  });
  wc.on('did-fail-load',(_e,code,_reason,_url,main)=>{if(main&&code!==-3)send({type:'did-fail-load'});});
  wc.on('did-finish-load',()=>{wc.session.flushStorageData();if(allowed(wc.getURL()))send({type:'did-finish-load',login:!native&&require('./login-route').isLoginRoute(wc.getURL())});});
  win.once('closed',quit);
  if(offscreen){
    paint=require('./mac-account-paint').painter(win,send);
    send({type:'surface'});
  }else send({type:'window',handle:win.getNativeWindowHandle().readUInt32LE()});
}
process.on('message',async request=>{
  const {op,id}=request;
  try{
    if(op==='close'){
      if(wc){wc.session.flushStorageData();await wc.session.cookies.flushStore();}
      await native?.close();
      return quit();
    }
    if(op==='open'&&!config)return await open(request.channel,request.accountId);
    if(paint&&(op==='viewport'||op==='ack'))return paint(request);
    if(op==='activity'){if(!native)wc.setBackgroundThrottling(!request.visible);return;}
    if(op==='home'){
      const dest=request.login===true&&!native?config.loginUrl:config.url;
      if(!dest||!allowed(dest))throw Error();
      await wc.loadURL(dest);return;
    }
    if(op==='reload'){wc.reload();return;}
    if(op==='pid'){send({id,result:{browser:process.pid,renderer:wc.getOSProcessId(),chromium:process.versions.chrome,windows:BrowserWindow.getAllWindows().length,hidden:!win.isVisible(),offscreen:wc.isOffscreen()}});return;}
    if(!allowed(wc.getURL())||request.epoch!==epoch)throw Error();
    if(op==='input'&&paint)return await paint(request);
    let result;
    if(op==='assist'){
      if(request.command.op==='focus')wc.focus();
      result=await invokePage(wc,request.command);
    }else if(op==='insert'){
      if(typeof request.text!=='string'||request.text.length>20000)throw Error();
      await wc.insertText(request.text);result=true;
    }else throw Error();
    send({id,result});
  }catch{if(id)send({id,failed:true});else send({type:'did-fail-load'});}
});
