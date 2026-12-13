'use strict';
// No external network or accounts. Exercise real views, IPC and rendering on synthetic messages.
const {app,BrowserWindow,WebContentsView}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
const root=process.argv.includes('--test-full')?path.resolve('dist/win-unpacked/resources/app.asar'):path.resolve(__dirname,'..');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-chat-')));
app.disableHardwareAcceleration();
const fixture=`<!doctype html><meta charset="utf-8"><main id="main">
  <div class="bubble"><div class="message"><span class="translatable-message">谢谢</span></div></div>
  <div class="bubble is-out"><div class="message"><span class="translatable-message">谢谢</span></div></div>
  <p><span id="text">你好，今天有时间吗？</span></p>
  <form><input type="password"></form>
  <footer><div class="input-message-input ql-editor" contenteditable="true" role="textbox"></div></footer>
  <button id="manual">Send locally</button><output></output><div id="counter">0</div></main>
  <script>
  document.querySelector('#manual').onclick=()=>{
    document.querySelector('output').textContent=document.querySelector('[contenteditable]').textContent;
    document.querySelector('#counter').textContent='1';
  };
  document.addEventListener('keydown',e=>{if(e.key==='Enter')document.querySelector('#counter').textContent='1'})</script>`;
app.on('session-created',s=>{
  s.protocol.handle('https',()=>new Response(fixture,{headers:{'Content-Type':'text/html;charset=utf-8'}}));
  s.webRequest.onBeforeRequest({urls:['http://*/*']},(_,cb)=>cb({cancel:true}));
});
async function until(fn){
  for(let i=0;i<120;i++){if(await fn())return;await wait(35);}
  throw Error('Timeout '+fn.toString());
}
async function testBubbles(win){
  const {invokePage}=require(path.join(root,'src/chat-assist'));
  const {active}=require(path.join(root,'src/plugin-registry'));
  const layouts={
    signal:'<div class="module-message--incoming"><span class="module-message__text--incoming">你好</span></div>',
    whatsapp:'<div id="main"><div class="message-in"><div data-pre-plain-text="test"><span class="selectable-text">你好</span></div></div></div>',
    telegram:'<div class="bubble"><div class="message"><span class="translatable-message">你好</span></div></div>',
    'google-voice':'<gv-text-message-item><div class="incoming"><span class="message-text">你好</span></div></gv-text-message-item>',
    textnow:'<div class="message incoming"><span class="message-text">你好</span></div>',
    zalo:'<div class="chat-item"><div class="message-in"><span class="text">你好</span></div></div>'
  };
  const view=new WebContentsView({webPreferences:{sandbox:true,nodeIntegration:false}});
  const wc=view.webContents;
  win.contentView.addChildView(view);view.setBounds({x:0,y:0,width:600,height:500});
  for(const p of active.filter(p=>p.inbound)){
    const html=layouts[p.id]||layouts[p.id.replace('-biz','')];
    assert.ok(html,p.id);
    await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html>'+html));
    const value=await invokePage(wc,{op:'scan',inbound:p.inbound,token:'test'});
    assert.equal(value.text,'你好',p.id);
    assert.ok((await invokePage(wc,{op:'show',auto:true,token:'test',text:'你好',translation:'Hello',mode:'translation'})).ok);
    assert.equal(await wc.executeJavaScript('document.body.innerText.trim()'),'Hello');
    await invokePage(wc,{op:'clear'});
    assert.equal(await wc.executeJavaScript('document.body.innerText.trim()'),'你好');
    console.log('PASS auto fixture',p.id);
  }
  win.contentView.removeChildView(view);wc.close();
}
async function run(win){
  await testBubbles(win);
  const js=code=>win.webContents.executeJavaScript(code);
  await js("(async()=>{const r=await HaituoAccess.enterLocal();if(!r.ok)throw Error(r.error);showApp()})()");
  const list=await js("haituo.plugins.filter(p=>p.kind==='web')");
  for(const p of list){
    if(p.state==='disabled'){
      await js("selectPage('appsettings');document.getElementById('as-"+p.id+"').click()");
      await until(()=>js("state.accounts.some(a=>a.channel==='"+p.id+"')"));
    }
    for(const acc of p.local){
      await js("selectAccount('"+acc.id+"');if(!state.fxOpen)toggleFeature('basic-translate',true)");
      await until(()=>win.contentView.children.some(v=>v.getVisible()&&!v.webContents.isLoading()));
      const wc=win.contentView.children.find(v=>v.getVisible()).webContents;
      const guest=code=>wc.executeJavaScript(code);
      await until(()=>guest("!!document.querySelector('#text')"));
      assert.equal(await guest("localStorage.getItem('mock-login')"),null);
      await guest("localStorage.setItem('mock-login','"+acc.id+"');document.body.id='beforeReturn'");
      await js("document.querySelector('[data-webch=home]').click()");
      await until(()=>!wc.isLoading()&&guest("!!document.querySelector('#text')&&!document.body.id"));
      assert.equal(await guest("localStorage.getItem('mock-login')"),acc.id);
      assert.equal(await js("document.querySelector('#chat-text').value"),'');
      await js(`(()=>{const input=document.querySelector('#incoming-lang');input.value='en';input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await guest("getSelection().selectAllChildren(document.querySelector('#text'))");
      await js("document.querySelector('#chat-pick').click()");
      await until(()=>js("document.querySelector('#chat-text').value==='你好，今天有时间吗？'"));
      await js("document.querySelector('#chat-read').click()");
      await until(()=>guest("document.querySelector('[data-ht-inline=manual]')?.textContent==='Hello, do you have time today?'"));
      assert.ok(await guest("document.querySelector('#text').offsetHeight>0"));
      await js(`(()=>{const input=document.querySelector('#incoming-mode');input.value='translation';input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await until(()=>guest("document.querySelector('#text').offsetHeight===0"));
      await guest("document.querySelector('#text').textContent='message edited'");
      await until(()=>guest("!document.querySelector('[data-ht-inline=manual]') && document.querySelector('#text').offsetHeight>0"));
      if(acc.channel==='telegram-k'){
        await js("document.querySelector('#chat-auto').click()");
        await until(()=>guest("!!document.querySelector('.bubble [data-ht-inline]')"));
        assert.equal(await guest("document.querySelector('.bubble [data-ht-inline]').textContent"),'Thank you');
        assert.equal(await guest("!!document.querySelector('.is-out [data-ht-inline]')"),false);
        await js("document.querySelector('#chat-auto').click()");
        await until(()=>guest("!document.querySelector('.bubble [data-ht-inline]')"));
      }
      await js("document.querySelector('#chat-new').click();document.querySelector('#chat-text').value='多少钱？';document.querySelector('#chat-reply').click()");
      await until(()=>js("document.querySelector('#chat-answer').textContent==='How much is it?'"));
      if(['whatsapp','telegram'].includes(p.id)){
        await guest("document.querySelector('[contenteditable]').textContent='draft'");
        await js("document.querySelector('#chat-insert').click()");
        await until(()=>js("document.querySelector('#chat-note').textContent.includes('未找到唯一')"));
        assert.equal(await guest("document.querySelector('[contenteditable]').textContent"),'draft');
        await guest("document.querySelector('[contenteditable]').textContent=''");
        await js("document.querySelector('#chat-insert').click()");
        await until(()=>guest("document.querySelector('[contenteditable]').textContent==='How much is it?'"));
      }
      assert.equal(await guest("document.querySelector('#counter').textContent"),'0');
      if(['whatsapp','telegram'].includes(p.id)){
        await guest("document.querySelector('#manual').click()");
        assert.equal(await guest("document.querySelector('output').textContent"),'How much is it?');
      }
      assert.equal(BrowserWindow.getAllWindows().length,1);
      console.log('PASS',p.id,acc.id);
      await js("selectPage('home')");
      await until(()=>!win.contentView.children.some(v=>v.getVisible()));
      await js("haituo.webchannels.sleep('"+acc.id+"')");
    }
  }
}
app.once('browser-window-created',(_event,win)=>{
  app.on('browser-window-created',(_event,extra)=>{console.error('Unexpected window',extra.id,new Error().stack);app.exit(1);});
  win.hide();win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',()=>run(win).then(()=>app.quit(),e=>{console.error(e);app.exit(1);}));
});
setTimeout(()=>app.exit(1),120000).unref();
require(path.join(root,'main.js'));
