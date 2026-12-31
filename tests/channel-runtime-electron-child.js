'use strict';
// LOCAL FIXTURE: no WhatsApp/Telegram/Signal account or external service is used.
const {app,BrowserWindow,WebContentsView}=require('electron');
const {ChannelRuntime}=require('../src/channel-runtime');
const {Worker}=require('node:worker_threads');
const {WebSocketServer}=require('ws');
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const runtime=new ChannelRuntime();
const out=path.resolve('artifacts/runtime');fs.mkdirSync(out,{recursive:true});
const report={fixture:true,realAccounts:'UNTESTED',checks:[],platform:process.platform,arch:process.arch};
let server,wss,win,directory;const clients=new Set();
const watchdog=setTimeout(()=>{console.error('Runtime fixture timeout');app.exit(1);},60000);watchdog.unref();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){const end=Date.now()+8000;while(Date.now()<end){if(await fn())return;await pause(50);}throw new Error('Fixture condition timeout');}
async function run(){
 runtime.bindApp(app);
 directory=fs.mkdtempSync(path.join(os.tmpdir(),'haituo-runtime-'));app.setPath('userData',directory);
 server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(`<!doctype html><title>LOCAL FIXTURE</title><textarea id="draft"></textarea><div style="height:3000px">Local fixture only</div><script>window.messages=[];window.socket=new WebSocket('ws://'+location.host);socket.onmessage=e=>messages.push(e.data);</script>`);});
 wss=new WebSocketServer({server});wss.on('connection',ws=>{clients.add(ws);ws.on('close',()=>clients.delete(ws));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 win=new BrowserWindow({width:900,height:700,show:false,webPreferences:{offscreen:true}});
 const workers=[];const views=[];
 for(const [i,channel] of ['whatsapp','telegram','signal'].entries()){
  const worker=new Worker('setInterval(()=>{},1000)',{eval:true});workers.push(worker);
  const view=new WebContentsView({webPreferences:{partition:'persist:runtime-fixture-'+i,contextIsolation:true,sandbox:true}});
  win.contentView.addChildView(view);views.push(view);
  runtime.register({view,window:win,accountId:'fixture-'+i,channel,scope:'fixture',workerIds:()=>worker.threadId>0?[worker.threadId]:[],dispose:()=>worker.terminate()});
  runtime.setBounds(view.webContents.id,{x:0,y:0,width:900,height:700});
  await runtime.run(channel,'fixture-'+i,()=>view.webContents.loadURL('http://127.0.0.1:'+server.address().port),win);
  await view.webContents.executeJavaScript(`document.querySelector('#draft').value='draft-${i}';window.scrollTo(0,500);window.identity='fixture-${i}';`);
 }
 runtime.setHostVisible(win,true);
 let navigations=0;for(const view of views)view.webContents.on('did-start-navigation',()=>{navigations++;});
 for(let i=0;i<120;i++){
  for(const view of views){runtime.setVisible(view.webContents.id,true);runtime.setBounds(view.webContents.id,{x:0,y:0,width:900,height:700});assert.equal([...runtime.entries.values()].filter(e=>e.visible).length,1);}
 }
 assert.equal(navigations,0);report.checks.push('360 cross-provider activations: one selected surface, zero reloads');
 for(const [i,view] of views.entries()){
  const state=await view.webContents.executeJavaScript(`({identity,draft:document.querySelector('#draft').value,scroll:scrollY})`);
  assert.equal(state.identity,'fixture-'+i);assert.equal(state.draft,'draft-'+i);assert.equal(state.scroll,500);
 }
 assert.equal(BrowserWindow.getAllWindows().length,1);report.checks.push('one host window; isolated identities, drafts and scroll positions preserved');
 await until(()=>clients.size===3);
 for(let i=0;i<8;i++)for(const ws of clients)ws.send('background-'+i);
 for(const view of views)await until(async()=>await view.webContents.executeJavaScript('messages.length')===8);
 report.checks.push('all three local websocket connections receive background messages while hidden');
 assert.equal(views[0].webContents.getBackgroundThrottling(),true);assert.equal(views[1].webContents.getBackgroundThrottling(),true);assert.equal(views[2].webContents.getBackgroundThrottling(),false);
 runtime.setHostVisible(win,false);assert.equal(runtime.snapshot().channels.filter(e=>e.visible).length,0);
 runtime.setHostVisible(win,true);assert.equal([...runtime.entries.values()].filter(e=>e.visible).length,1);
 report.checks.push('hidden rendering throttled; host hide/show restores only the selected account');
 report.before=runtime.snapshot();report.ownedPids=[...new Set(app.getAppMetrics().map(m=>m.pid).filter(p=>p>0))];
 app.on('will-quit',()=>{
  report.after=runtime.snapshot();report.workerThreadIdsAfter=workers.map(w=>w.threadId);
  assert.equal(report.after.channels.length,0);assert.equal(report.after.disposing,0);assert.ok(workers.every(w=>w.threadId===-1));
  report.checks.push('all registered views destroyed and all owned fixture workers terminated before quit');
  fs.writeFileSync(path.join(out,'process-evidence.json'),JSON.stringify(report,null,2));
  for(const ws of clients)ws.terminate();wss.close();server.close();
 });
 console.log('PASS runtime Electron fixture; beginning graceful quit');app.quit();
}
app.whenReady().then(run).catch(error=>{console.error(error);app.exit(1);});
