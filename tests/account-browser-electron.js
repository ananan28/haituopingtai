'use strict';
// Only temporary profiles and intercepted fixture pages. Nothing is ever shown.
const {app,BrowserWindow,session}=require('electron');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
if(process.argv.includes('--haituo-account-browser')){
  app.whenReady().then(()=>{
    session.defaultSession.protocol.handle('https',()=>new Response(`<!doctype html><meta charset="utf-8"><style>html{background:#204060}body{margin:0}input{width:200px;height:60px}</style>
      <input><span class="message"></span>
      <script>
        let id=localStorage.getItem('mock');
        if(!id){id=crypto.randomUUID();localStorage.setItem('mock',id)}
        const editor=document.querySelector('input');
        editor.onclick=()=>{document.documentElement.style.background='#008040'};
        editor.oninput=()=>{
          if(editor.value==='海拓')document.documentElement.style.background='#804020';
          if(editor.value==='海')document.documentElement.style.background='#408020';
        };
        window.addEventListener('wheel',()=>{document.documentElement.style.background='#402080'});
        document.querySelector('.message').textContent=window.open('about:blank')===null?id:'popup';
      </script>`,{headers:{'content-type':'text/html'}}));
  });
  require('../src/account-browser-child');
  return;
}
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ab-')));
app.commandLine.appendSwitch('isolated-accounts');
const {accountBrowser,component}=require('../src/account-browser');
const views=[];
async function run(){
  const win=new BrowserWindow({show:false});
  function open(id,channel='telegram-k'){
    const events=[];
    const view=accountBrowser({win,scope:'fixture',accountId:id,channel,
      report:type=>events.push(type),entryFile:__filename,helper:component()});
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
  const bridges=[];
  if(process.platform==='win32'){
    const cp=require('node:child_process'),spawn=cp.spawn;
    cp.spawn=(file,...args)=>{
      const child=spawn(file,...args);
      if(file===component())bridges.push(child);
      return child;
    };
    try{require('../src/window-broker');}finally{cp.spawn=spawn;}
  }
  const a=open('a'),b=open('b');
  await Promise.all([ready(a),ready(b)]);
  const pa=await a.pids(),pb=await b.pids();
  assert.notEqual(pa.browser,pb.browser);assert.notEqual(pa.renderer,pb.renderer);
  assert.equal(pa.browser,a.browserPid);
  assert.equal(pa.chromium,process.versions.chrome);assert.equal(pb.chromium,pa.chromium);
  assert.equal(pa.windows,1);assert.equal(pb.windows,1);
  console.log('PASS single attached window per child, shared Chromium version',pa.chromium);
  const one=await read(a),two=await read(b);assert.notEqual(one,two);
  assert.notEqual(one,'popup');assert.notEqual(two,'popup');
  console.log('PASS distinct browser and renderer processes, same-origin independent storage');
  if(process.platform==='darwin'){
    assert.ok(pa.hidden&&pb.hidden&&pa.offscreen&&pb.offscreen);
    assert.equal(BrowserWindow.getAllWindows().length,1);
    assert.equal(win.contentView.children.length,0);
    const color=async (view,expected)=>{
      let value;
      for(let i=0;i<100;i++){
        if(!view.getVisible()){await wait(100);continue;}
        value=await view.webContents.executeJavaScript("Array.from(document.querySelector('canvas').getContext('2d').getImageData(300,220,1,1).data).slice(0,3)");
        if(view.getVisible()&&value.every((n,j)=>Math.abs(n-expected[j])<6))return;
        await wait(100);
      }
      assert.fail('expected '+expected+' got '+value);
    };
    a.setVisible(true);
    let target;
    for(let i=0;i<100&&!target;i++){
      target=win.contentView.children.find(v=>v.getVisible());
      if(!target)await wait(100);
    }
    assert.ok(target,'visible surface');
    await color(target,[32,64,96]);
    console.log('PASS offscreen account rendered in host');
    const click="for(const type of ['mousedown','mouseup'])window.dispatchEvent(new MouseEvent(type,{clientX:40,clientY:20,detail:1}))";
    const type="const field=document.querySelector('textarea');field.value='海拓';field.dispatchEvent(new Event('input'))";
    await target.webContents.executeJavaScript(click);
    await color(target,[0,128,64]);
    await target.webContents.executeJavaScript(type);
    await color(target,[128,64,32]);
    await target.webContents.executeJavaScript("document.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace'}))");
    await color(target,[64,128,32]);
    await target.webContents.executeJavaScript("window.dispatchEvent(new WheelEvent('wheel',{clientX:100,clientY:110,deltaY:80}))");
    await color(target,[64,32,128]);
    console.log('PASS Chinese text, backspace, scroll');
    a.setVisible(false);b.setVisible(true);
    await target.webContents.executeJavaScript(click);
    const second=win.contentView.children.find(v=>v!==target);
    await color(second,[32,64,96]);
    assert.equal(target.getVisible(),false);
    b.setVisible(false);a.setBounds({x:10,y:8,width:700,height:480});a.setVisible(true);
    target=win.contentView.children.find(v=>v!==second);
    await color(target,[64,32,128]);
    assert.equal(target.getBounds().width,700);
    await wait(2100);
    assert.equal(win.contentView.children.length,1);
    a.setVisible(false);b.setVisible(true);
    const restored=win.contentView.children.find(v=>v!==target);
    assert.ok(restored);
    for(let i=0;i<100&&!restored.getVisible();i++)await wait(100);
    await color(restored,[32,64,96]);
    console.log('PASS restored released surface');
    console.log('PASS pointer, text, switching, hidden input rejection and resize');
  }
  if(process.platform==='win32'){
    assert.equal(bridges.length,1);
    a.setVisible(true);
    bridges[0].kill();
    for(let i=0;i<100&&bridges.length<2;i++)await wait(50);
    assert.equal(bridges.length,2);
    a.setVisible(false);b.setVisible(true);
    await wait(500);
    assert.equal(bridges[1].exitCode,null);
    assert.equal(await read(a),one);assert.equal(await read(b),two);
    assert.equal((await a.pids()).renderer,pa.renderer);
    assert.equal((await b.pids()).renderer,pb.renderer);
    console.log('PASS shared bridge restart preserves both renderers and account data');
  }
  await wait(2000); // let the initial persistent write reach disk before abrupt exit
  process.kill(pa.browser);
  for(let i=0;i<80&&!a.webContents.isDestroyed();i++)await wait(100);
  assert.ok(a.webContents.isDestroyed());
  if(process.platform==='darwin')assert.equal(win.contentView.children.length,1);
  assert.equal(await read(b),two);
  await wait(500);
  const a2=open('a');await ready(a2);assert.equal(await read(a2),one);
  assert.equal(await read(b),two);
  assert.equal(win.isVisible(),false);
  console.log('PASS restart preserves profile, crash leaves second browser running');
  const tk=open('tk','tiktok');await ready(tk);
  const initial=await read(tk),config=require('../src/plugin-registry').web.get('tiktok');
  tk.events.length=0;await tk.webContents.loadURL(config.loginUrl);await ready(tk);
  assert.equal((await tk.webContents.assist({op:'scan',token:'guard',inbound:'.message'})).login,true);
  tk.events.length=0;await tk.webContents.loadURL(config.url);await ready(tk);
  assert.equal(await read(tk),initial);
  assert.equal((await tk.pids()).windows,1);
  console.log('PASS isolated TikTok login round trip in one window');
}
function finish(code){for(const v of views)v.webContents.close();setTimeout(()=>app.exit(code),1500);}
app.whenReady().then(run).then(()=>finish(0),e=>{console.error(e);finish(1);});
setTimeout(()=>finish(1),95000).unref();
