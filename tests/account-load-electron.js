'use strict';
// Disposable, intercepted chat pages. Never contact a platform or open the user's profile.
const {app,BrowserWindow,session}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const wait=require('node:timers/promises').setTimeout;
const assert=require('node:assert/strict');
if(process.argv.includes('--haituo-account-browser')){
  app.whenReady().then(()=>{
    session.defaultSession.protocol.handle('https',()=>new Response(`<!doctype html><meta charset="utf-8">
      <style>body{background:#234;color:white}p{padding:8px;background:#345}</style>
      <span class="message"></span><main></main><script>
      const marker=localStorage.marker ||= crypto.randomUUID();
      const box=document.querySelector('main');
      let count=0;
      function tick(){
        const p=document.createElement('p');
        p.textContent='测试对话 '+(++count)+' • This is a temporary bilingual test message.';
        box.prepend(p);if(box.children.length>150)box.lastChild.remove();
        document.querySelector('.message').textContent=marker+':'+count;
      }
      for(let i=0;i<150;i++)tick();
      setInterval(tick,500);
      </script>`,{headers:{'content-type':'text/html'}}));
  });
  require('../src/account-browser-child');
  return;
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ht-load-'));
app.setPath('userData',root);app.setPath('sessionData',root);
app.commandLine.appendSwitch('isolated-accounts');
const {component,accountBrowser}=require('../src/account-browser');
const windows=process.platform==='win32';
const views=[],markers=new Set(),samples=[];
let checks=0,switches=0,active,win;
const start=Date.now();
function sample(label){
  // Snapshot all descendants (including GPU, utility, and Windows window helpers).
  // Exclude the sampler itself. Working set/RSS includes shared pages in each process.
  const output=windows?execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    'Get-CimInstance Win32_Process | Where-Object {$_.ProcessId -ne $PID} | ForEach-Object {"$($_.ProcessId) $($_.ParentProcessId) $([int64]($_.WorkingSetSize/1024))"}'
  ],{windowsHide:true,encoding:'utf8',timeout:20000}):
    execFileSync('/bin/ps',['-axo','pid=,ppid=,rss=,comm='],{encoding:'utf8',timeout:10000});
  const rows=output.trim().split(/\r?\n/).filter(line=>!line.endsWith('/ps')).map(line=>line.trim().split(/\s+/,3).map(Number));
  const tree=new Set([process.pid]);
  for(let n=-1;n!==tree.size;){
    n=tree.size;
    for(const [pid,ppid] of rows)if(tree.has(ppid))tree.add(pid);
  }
  for(const v of views)assert.ok(tree.has(v.browserPid),'missing child '+v.browserPid);
  const total=rows.filter(([pid])=>tree.has(pid)).reduce((n,row)=>n+row[2],0);
  assert.ok(total>0);
  const record={label,accounts:views.length,seconds:Math.round((Date.now()-start)/1000),processes:tree.size,MiB:Math.round(total/1024),freeMiB:Math.round(os.freemem()/1048576)};
  console.log('SAMPLE',JSON.stringify(record));samples.push(record);
}
async function ready(v){
  for(let i=0;i<450;i++){
    if(v.loaded)return;
    if(v.webContents.isDestroyed()||v.error)break;
    await wait(100);
  }
  throw Error('startup failed '+v.index);
}
async function verify(v){
  assert.ok(!v.error&&!v.webContents.isDestroyed());
  const wc=v.webContents;
  await wc.assist({op:'clear'});
  const row=await wc.assist({op:'scan',token:'load',inbound:'.message'});
  assert.ok(row.ok,'unresponsive account '+v.index);
  const [id,count]=row.text.split(':');
  if(!v.marker){assert.ok(!markers.has(id));markers.add(id);v.marker=id;}
  assert.equal(v.marker,id);
  assert.ok(+count>(v.count||0),'stalled page '+v.index);
  v.count=+count;checks++;
}
function select(v){
  if(active===v)return;
  active?.setVisible(false);active=v;v.setVisible(true);switches++;
}
async function run(){
  console.log('HOST',process.platform,process.arch,os.cpus().length,Math.round(os.totalmem()/1048576),'MiB',process.versions.chrome);
  win=new BrowserWindow({show:false,width:1100,height:800});
  await wait(1200);sample('baseline');
  for(const target of [1,3,6,10]){
    const batch=[];
    while(views.length<target){
      const index=views.length;
      const v=accountBrowser({win,channel:'telegram-k',scope:'load',accountId:'fixture-'+index,entryFile:__filename,helper:component(),
        report:type=>{if(type==='did-finish-load')v.loaded=true;if(type==='did-fail-load')v.error=true;}});
      v.index=index;v.setBounds({x:10,y:10,width:960,height:660});
      views.push(v);batch.push(ready(v));
    }
    await Promise.all(batch);
    const pids=await Promise.all(views.map(v=>v.pids()));
    assert.equal(new Set(pids.flatMap(p=>[p.browser,p.renderer])).size,2*target);
    for(const p of pids)assert.ok(p.renderer&&p.windows===1);
    const rounds=target===10?12:2;
    for(let r=0;r<rounds;r++){
      const until=Date.now()+6000;
      do{select(views[switches%target]);await wait(900);}while(Date.now()<until);
      await Promise.all(views.map(verify));
      assert.equal(BrowserWindow.getAllWindows().length,1);
      assert.ok(!win.isVisible());
      sample('active');
    }
  }
  const sleeping=views.splice(1);select(views[0]);
  for(const v of sleeping)v.webContents.close();
  await wait(8000);await verify(views[0]);sample('sleep9');
  const last=samples.at(-1);
  assert.ok(last.processes<=samples[2].processes+2,'processes not released');
  console.log('PASS LOAD',JSON.stringify({checks,switches,unique:markers.size,peakMiB:Math.max(...samples.map(s=>s.MiB))}));
}
function finish(code){for(const v of views)v.webContents.close();setTimeout(()=>app.exit(code),2000);}
app.whenReady().then(run).then(()=>finish(0),e=>{console.error(e);finish(1);});
setTimeout(()=>finish(2),420000).unref();
