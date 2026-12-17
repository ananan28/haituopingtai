'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-line-captions-')));
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,sandbox:true}});
  await win.loadURL('data:text/html,<body style="height:600px"></body>');
  const js=s=>win.webContents.executeJavaScript(s);
  const source=fs.readFileSync(path.join(__dirname,'../plugins/line/view.js'),'utf8');
  await js(`(()=>{
    window.pluginReady=new Set(['line']);window.pluginViews=new Map();
    window.mode='both';window.reads=0;window.bad=false;
    window.ChatPanel={preferences:()=>({lang:'zh-CN',engine:'offline',mode})};
    window.haituo={adapters:{line:{
      open:async()=>({ok:true,connected:true,supported:true}),setVisible(){},setBounds(){},onGone(){},
      async caption(id,p){if(!p.active)return {};reads++;return bad?{source:'Untranslated',error:'failed'}:{source:'Hello',translation:'你好'};}
    }}};
    ${source}
    const root=pluginViews.get('line').build({id:'local:line-1'});
    document.body.append(root);
    root.querySelector('.webch-host').style.height='300px';
  })()`);
  async function until(code){
    for(let i=0;i<100;i++){if(await js(code))return;await wait(50);}
    assert.fail(code);
  }
  await until("!document.querySelector('input').disabled");
  await wait(200);
  assert.equal(await js('reads'),0);
  await js("document.querySelector('input').click()");
  await until("document.querySelector('.line-answer').textContent==='你好'");
  assert.equal(await js("document.querySelector('.line-source').textContent"),'Hello');
  await js("mode='translation'");
  await until("!document.querySelector('.line-source').textContent");
  await js('bad=true');
  await until("document.querySelector('.line-source').textContent==='Untranslated'");
  await js("document.querySelector('input').click()");
  const reads=await js('reads');await wait(1300);
  assert.equal(await js('reads'),reads);
  assert.equal(await js("document.querySelector('.line-answer').textContent"),'');
  assert.equal(win.isVisible(),false);
  console.log('PASS opt-in, bilingual, translation only, failure fallback and stop');
}).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
setTimeout(()=>app.exit(2),25000).unref();
