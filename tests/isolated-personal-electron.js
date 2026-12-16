'use strict';
// No accounts, no input and no visible windows. Load the packaged workers and
// confirm their browser/renderer processes, official entry and assistant IPC.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
if(!process.argv.includes('--public-pages'))throw Error('Public page opt-in required');
const resources=path.resolve('dist/isolated-chat/win-unpacked/resources');
const root=path.join(resources,'app.asar');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'h-')));
const {accountBrowser}=require(path.join(root,'src/account-browser'));
const opened=[];
async function run(){
  const win=new BrowserWindow({show:false});
  const ids=new Set([process.pid]);
  const jobs=['telegram-a','whatsapp','signal'].map(async channel=>{
    const events=[];
    const view=accountBrowser({win,scope:'local:workspace',accountId:'local:'+channel+'-1',
      channel,helper:path.join(resources,'AccountWindow.exe'),entryFile:root,report:type=>events.push(type)});
    opened.push(view);
    view.setBounds({x:0,y:0,width:820,height:580});
    for(let i=0;i<600&&!events.includes('did-finish-load')&&!events.includes('did-fail-load');i++)await wait(250);
    console.log(channel,events.join(','));
    assert.ok(events.includes('did-finish-load'),channel);
    const pid=await view.pids();
    assert.notEqual(pid.renderer,0);
    assert.ok(!ids.has(pid.browser)&&!ids.has(pid.renderer));ids.add(pid.browser);ids.add(pid.renderer);
    assert.ok((await view.webContents.assist({op:'clear'})).ok);
    console.log('PASS embedded browser process and translation bridge',channel);
  });
  const results=await Promise.allSettled(jobs);
  for(const r of results)if(r.status==='rejected')throw r.reason;
  assert.equal(ids.size,7);assert.ok(!win.isVisible());
}
function finish(code){for(const v of opened)v.webContents.close();setTimeout(()=>app.exit(code),3500);}
app.whenReady().then(run).then(()=>finish(0),e=>{console.error(e);finish(1);});
setTimeout(()=>finish(1),180000).unref();
