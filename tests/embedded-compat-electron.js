'use strict';
// Only synthetic accounts and locally intercepted documents in a fresh sessionData root.
const {app,BrowserWindow,ipcMain,session}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'haituo-compat-'));
app.setPath('userData',tmp);
app.setPath('sessionData',tmp);
app.commandLine.appendSwitch('isolated-accounts');
const accounts=['telegram-k','telegram-a'].map(channel=>({channel,id:'local:'+channel+'-1'}));
const identity={scope:'fixture',local:true,accounts,accountIds:accounts.map(a=>a.id)};
const mod=require.resolve('../runtime-access');
require.cache[mod]={exports:{trusted:()=>true,can:()=>true,current:()=>identity,onChange(){}}};
const handlers=new Map();
ipcMain.handle=(name,fn)=>handlers.set(name,fn);
const channels=require('../src/webchannels');
async function run(){
  const win=new BrowserWindow({show:false});
  const event={sender:win.webContents};
  const views=new Map();
  channels.init({getMainWindow:()=>win,manager:{allows:()=>true,track(){},background(){},attach:(_,id,v)=>views.set(id,v)}});
  const locations=new Set(),renderers=new Set();
  const call=(name,...args)=>handlers.get('webchannels:'+name)(event,...args);
  for(const {id,channel} of accounts){
    const partition=channels.partitionFor(id,identity.scope,channel);
    const s=session.fromPartition(partition);
    assert.equal(s.storagePath,path.join(tmp,'Partitions',partition.slice(8)));
    locations.add(s.storagePath);
    fs.mkdirSync(s.storagePath,{recursive:true});
    s.protocol.handle('https',()=>new Response('<!doctype html><title>fixture</title>',{headers:{'content-type':'text/html'}}));
    for(let i=0;i<2;i++){
      const result=call('open',id,channel);
      assert.equal(result.runtime?.mode,'embedded',JSON.stringify(result));
      assert.equal(result.runtime.chromium,process.versions.chrome);
      const view=views.get(id),wc=view.webContents;
      assert.ok(win.contentView.children.includes(view));
      assert.equal(wc.session,s);
      await once(wc,'did-finish-load');
      assert.equal(await wc.executeJavaScript("window.open('about:blank')===null"),true);
      assert.equal(await wc.executeJavaScript("localStorage.getItem('fixture')"),i?id:null);
      if(!i){
        await wc.executeJavaScript("localStorage.setItem('fixture',"+JSON.stringify(id)+")");
        s.flushStorageData();
        call('sleep',id);
      }else renderers.add(wc.getOSProcessId());
    }
  }
  assert.equal(locations.size,2);assert.equal(renderers.size,2);
  assert.equal(BrowserWindow.getAllWindows().length,1);assert.ok(!win.isVisible());
  console.log('PASS embedded, partition reuse, same-origin separation, popup denied',process.platform,process.arch,process.versions.chrome,process.versions.electron);
  channels.destroyAll();
}
app.whenReady().then(run).then(()=>app.exit(0),e=>{console.error(e);app.exit(1)});
setTimeout(()=>app.exit(2),45000).unref();
