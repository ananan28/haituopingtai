'use strict';
// Default is fully offline. --public-pages visits only public entry points in a fresh profile.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
const online=process.argv.includes('--public-pages');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-web-test-')));
app.disableHardwareAcceleration();
async function until(fn,ms=5000){
  const end=Date.now()+ms;
  do{const result=await fn(); if(result)return result; await wait(35);}while(Date.now()<end);
  throw Error('Timeout waiting for '+fn.toString().slice(0,110));
}
const sessions=new Set();
app.on('session-created',s=>{
  s.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
  s.on('will-download',event=>event.preventDefault());
  if(!online) s.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_,cb)=>cb({cancel:true}));
});
async function run(win){
  const js=code=>win.webContents.executeJavaScript(code);
  await js("(async()=>{const r=await HaituoAccess.enterLocal();if(!r.ok)throw Error(r.error);showApp()})()");
  const entries=await js("haituo.plugins.filter(p=>p.preview)");
  assert.ok(entries.length);
  const accounts=await js('state.accounts.map(a=>a.channel)');
  for(const id of ['tiktok','facebook','google-voice','textnow'])assert.ok(accounts.includes(id),id);
  const toggle=async(p,on)=>{
    await js("selectPage('appsettings');document.getElementById('as-"+p.id+"').click()");
    await until(()=>js("state.accounts.some(a=>a.channel==='"+p.id+"')==="+on));
  };
  let responses=0;
  for (const p of entries.sort((a,b)=>Number(b.defaultEnabled)-Number(a.defaultEnabled))){
    if(!p.defaultEnabled) await toggle(p,true);
    const acc=p.local[0].id;
    const result=await js("haituo.webchannels.open('"+acc+"','telegram-k')");
    assert.equal(result.ok,false);
    const created=new Promise(resolve=>app.once('web-contents-created',(_event,wc)=>{
      const response=new Promise(done=>{
        wc.once('did-navigate',(_e,url,code)=>done([code,new URL(url).hostname]));
        wc.once('did-fail-load',(_e,code,_d,_url,main)=>{if(main)done([code,'error']);});
      });
      resolve({wc,response});
    }));
    await js("selectAccount('"+acc+"')");
    assert.ok(await js("!!document.querySelector('.webch-host')"),p.id);
    const {wc,response}=await created;
    assert.ok(!sessions.has(wc.session)); sessions.add(wc.session);
    const view=await until(()=>win.contentView.children.find(v=>v.webContents===wc && v.getBounds().width>200));
    assert.equal(BrowserWindow.getAllWindows().length,1);
    const [code,origin]=await Promise.race([response,wait(16000).then(()=>[0,'timeout'])]);
    if(online){
      if(code>=200 && code<400 && p.hosts.includes(origin)) responses++;
      console.log('PUBLIC',p.id,code,origin);
      assert.match(wc.getUserAgent(),/Electron\//);
      assert.ok(view.getVisible(),p.id+' should show in the host');
    }else{
      assert.equal(code,-20,'test profile must block network');
      assert.ok(await js("document.querySelector('.webch-host')!==null"));
    }
    await js("selectPage('home')");
    await until(()=>!view.getVisible());
    await toggle(p,false);
    await until(()=>wc.isDestroyed());
    assert.equal((await js("haituo.webchannels.open('"+acc+"','"+p.id+"')")).ok,false);
    if(p.defaultEnabled)await toggle(p,true);
  }
  if(online)assert.equal(responses,entries.length,'some public entry points need investigation');
  console.log('PASS',sessions.size,'isolated sessions, account binding, hide and release',online?'public responses '+responses:'offline');
}
app.once('browser-window-created',(_event,win)=>{
  win.hide();win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',()=>run(win).then(()=>app.quit(),e=>{console.error(e);app.exit(1);}));
});
setTimeout(()=>{console.error('Web plugin test timed out');app.exit(1);},online?460000:60000).unref();
require(process.argv.includes('--test-full')?path.resolve('dist/win-unpacked/resources/app.asar/main.js'):'../main.js');
