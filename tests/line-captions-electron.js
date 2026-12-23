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
  await js(`(()=>{
    pluginViews.get('line').onBeforeRender();
    window.haituo.adapters.line.open=async()=>({ok:true,supported:true,mac:true,integrated:true,connected:true});
    window.allowSend=false;window.sent=0;
    ChatPanel.preferences=()=>({lang:'zh-CN',engine:'phrases',mode,preview:true,out:'en',back:true});
    window.haituo.adapters.line.workspace=async(_,p)=>{
      if(p.op==='preview')return {ok:true,text:'Hello'};
      if(p.op==='send'){sent++;return {ok:true};}
      return {contacts:[{name:'Alice',selected:true,key:'11'}],peer:'11',title:'Alice',canSend:allowSend,
        rows:[{text:'Hello',translation:p.auto?'你好':''},{text:'<b>safe</b>',out:true}]};
    };
    const root=pluginViews.get('line').build({id:'local:line-1'});
    document.body.replaceChildren(root);
    root.querySelector('.webch-host').style.height='320px';
  })()`);
  await until("document.querySelector('.line-theirs')?.textContent==='Hello'");
  assert.equal(await js("document.querySelector('.line-mine').textContent"),'<b>safe</b>');
  assert.ok(await js("document.querySelector('.line-editor textarea').disabled"));
  await js("allowSend=true;mode='both';document.querySelector('input').click()");
  await until("document.querySelector('.line-theirs')?.textContent==='Hello你好'");
  await js("mode='translation'");
  await until("document.querySelector('.line-theirs')?.textContent==='你好'");
  await js("const draft=document.querySelector('.line-editor textarea');draft.value='draft';draft.dispatchEvent(new Event('input'));document.querySelector('.line-editor button').click()");
  await until("!document.querySelector('.line-preview').hidden");
  assert.equal(await js("document.querySelector('.line-editor textarea').value"),'draft');
  await js("document.querySelector('.line-preview button').click()");
  assert.equal(await js("document.querySelector('.line-editor textarea').value"),'Hello');
  assert.equal(await js('sent'),0);
  assert.equal(BrowserWindow.getAllWindows().length,1);
  await js("pluginViews.get('line').onBeforeRender()");
  assert.equal(await js("!!document.querySelector('.line-workspace')"),false);
  await js(`(()=>{
    window.steps=[];
    window.haituo.adapters.line.open=async()=>({ok:true,supported:true,mac:true,connected:false});
    window.haituo.adapters.line.refresh=async(id,mode)=>{
      steps.push(mode);
      return {ok:true,connected:mode!=='disconnect',login:mode==='login',integrated:mode==='integrated'};
    };
    const root=pluginViews.get('line').build({id:'local:line-1'},()=>true);
    document.body.replaceChildren(root);
    root.querySelector('.webch-host').style.height='320px';
  })()`);
  await until("!document.querySelector('#line-connect').disabled");
  await js("document.querySelector('#line-mode').value='login';document.querySelector('#line-connect').click()");
  await until("!document.querySelector('#line-finish').hidden");
  assert.equal(await js("document.querySelector('input').disabled"),true);
  assert.equal(await js("!!document.querySelector('.line-workspace')"),false);
  await js("document.querySelector('#line-finish').click()");
  await until("!!document.querySelector('.line-workspace')");
  assert.equal(await js("steps.join(',')"),'login,disconnect,integrated');
  await js("pluginViews.get('line').onBeforeRender()");
  console.log('PASS LINE official login mode, captions paused and manual transition');
  console.log('PASS single window, read-only fallback, safe transcript rendering and no synthetic send');
  console.log('PASS opt-in, bilingual, translation only, failure fallback and stop');
}).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
setTimeout(()=>app.exit(2),25000).unref();
