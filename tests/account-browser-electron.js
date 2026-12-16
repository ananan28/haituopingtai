'use strict';
// Only temporary profiles and intercepted fixture pages. Nothing is ever shown.
const {app,BrowserWindow,session}=require('electron');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
if(process.argv.includes('--haituo-account-browser')){
  app.whenReady().then(()=>{
    session.defaultSession.protocol.handle('https',()=>new Response(`<!doctype html><meta charset="utf-8"><span class="message"></span>
      <script>
        let id=localStorage.getItem('mock');
        if(!id){id=crypto.randomUUID();localStorage.setItem('mock',id)}
        document.querySelector('.message').textContent=window.open('about:blank')===null?id:'popup';
      </script>`,{headers:{'content-type':'text/html'}}));
  });
  require('../src/account-browser-child');
  return;
}
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ab-')));
const {accountBrowser}=require('../src/account-browser');
const views=[];
async function run(){
  const win=new BrowserWindow({show:false});
  function open(id){
    const events=[];
    const view=accountBrowser({win,scope:'fixture',accountId:id,channel:'telegram-k',
      report:type=>events.push(type),entryFile:__filename,helper:path.resolve('dist/AccountWindow.exe')});
    view.events=events;views.push(view);view.setBounds({x:0,y:0,width:600,height:400});
    return view;
  }
  async function ready(view){
    for(let i=0;i<300;i++){
      if(view.events.includes('did-finish-load'))return;
      if(view.webContents.isDestroyed())break;
      await wait(100);
    }
    throw Error('Not ready '+JSON.stringify(view.events));
  }
  const read=async v=>{
    await v.webContents.assist({op:'clear'});
    const row=await v.webContents.assist({op:'scan',token:'fixture',inbound:'.message'});
    assert.ok(row.ok);return row.text;
  };
  const a=open('a'),b=open('b');
  await Promise.all([ready(a),ready(b)]);
  const pa=await a.pids(),pb=await b.pids();
  assert.notEqual(pa.browser,pb.browser);assert.notEqual(pa.renderer,pb.renderer);
  assert.equal(pa.browser,a.browserPid);
  assert.equal(pa.chromium,process.versions.chrome);assert.equal(pb.chromium,pa.chromium);
  assert.equal(pa.windows,1);assert.equal(pb.windows,1);
  console.log('PASS single attached window per child, shared Chromium version',pa.chromium);
  const one=await read(a),two=await read(b);assert.notEqual(one,two);
  console.log('PASS distinct browser and renderer processes, same-origin independent storage');
  await wait(2000); // let the initial persistent write reach disk before abrupt exit
  process.kill(pa.browser);
  for(let i=0;i<80&&!a.webContents.isDestroyed();i++)await wait(100);
  assert.ok(a.webContents.isDestroyed());assert.equal(await read(b),two);
  await wait(500);
  const a2=open('a');await ready(a2);assert.equal(await read(a2),one);
  assert.equal(await read(b),two);
  assert.equal(win.isVisible(),false);
  console.log('PASS restart preserves profile, crash leaves second browser running');
}
function finish(code){for(const v of views)v.webContents.close();setTimeout(()=>app.exit(code),1500);}
app.whenReady().then(run).then(()=>finish(0),e=>{console.error(e);finish(1);});
setTimeout(()=>finish(1),95000).unref();
