'use strict';
// No external network or accounts. Exercise real views, IPC and rendering on synthetic messages.
const {app,BrowserWindow,WebContentsView}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
const personal=process.argv.includes('--personal');
const withModel=personal||process.argv.includes('--source-offline');
const root=personal?path.resolve('dist',process.argv.includes('--isolated-build')?'isolated-chat':'personal-chat','win-unpacked/resources/app.asar'):process.argv.includes('--test-full')?path.resolve('dist/win-unpacked/resources/app.asar'):path.resolve(__dirname,'..');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-chat-')));
app.disableHardwareAcceleration();
const fixture=`<!doctype html><meta charset="utf-8"><main id="main"><header class="chat-info"><span class="peer-title" dir="auto">Chat 1</span></header>
  <div class="bubble"><div class="message"><span class="translatable-message">谢谢</span></div></div>
  <div class="bubble is-out"><div class="message"><span class="translatable-message">谢谢</span></div></div>
  <p><span id="text">你好，今天有时间吗？</span></p>
  <form hidden><input type="password"></form>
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
  const {invokePage,createAssist}=require(path.join(root,'src/chat-assist'));
  const ids=['whatsapp','telegram','signal','facebook','messenger','instagram','tiktok','twitter','xchat','google-voice','google-voice-biz','textnow','textfree','zalo','line-biz','line-works'];
  const registry=process.argv.includes('--fixtures-only')?{
    active:ids.map(id=>require(path.join(root,'plugins',id,'plugin.json'))),
    groups:new Map(ids.map(id=>[id,id]))
  }:require(path.join(root,'src/plugin-registry'));
  const {active}=registry;
  const layouts={
    signal:'<div class="module-message--incoming"><span class="module-message__text--incoming">你好</span></div>',
    whatsapp:'<div id="main"><div class="message-in"><div data-pre-plain-text="test"><span class="selectable-text">你好</span></div></div></div>',
    telegram:'<div class="bubble"><div class="message"><span class="translatable-message">你好</span></div></div>',
    'google-voice':'<gv-text-message-item><div class="incoming"><span class="message-text">你好</span></div></gv-text-message-item>',
    textnow:'<div class="message incoming"><span class="message-text">你好</span></div>',
    zalo:'<div class="chat-item"><div class="message-in"><span class="text">你好</span></div></div>'
  };
  const directions={
    'line-biz':'<div data-message-id="ab" data-direction="incoming"><span class="message-text">你好</span></div>',
    'line-works':'<div class="msg_item" data-direction="incoming"><div class="msg_body"><span class="text">你好</span></div></div>',
    facebook:'<div role="main"><div role="row" data-direction="incoming"><span dir="auto">你好</span></div></div>',
    twitter:'<div data-testid="messageEntry" data-direction="incoming"><span data-testid="tweetText">你好</span></div>',
    tiktok:'<div data-e2e="chat-item" data-direction="incoming"><span data-e2e="chat-message-text">你好</span></div>'
  };
  Object.assign(layouts,directions,{xchat:directions.twitter,messenger:directions.facebook,instagram:directions.facebook,textfree:layouts.textnow});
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
    if(!['signal','telegram','whatsapp'].includes(p.id)){
      const out=html.replace('incoming','outgoing').replace('class="chat-item"','class="chat-item me"').replace('message-in','message-out');
      const load=markup=>wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html>'+markup));
      const entry={view,channel:p.id};
      const assist=createAssist({access:{current:()=>({local:true,scope:'test',accountIds:['local:test']}),revision:()=>1,can:()=>true},
        manager:{currentView:()=>entry},registry});
      const scan=(incoming,back)=>assist('local:test',{op:'scan',incoming,back,lang:'en',mode:'translation',engine:'phrases'});
      await load('<section data-chat-type="group">'+html+'</section>');
      const privateOnly={op:'scan',incoming:true,back:false,lang:'en',mode:'both',engine:'phrases',group:false,direct:true};
      assert.equal((await assist('local:test',privateOnly)).ok,false,p.id);
      await wc.executeJavaScript("document.querySelector('section').dataset.chatType='direct'");
      assert.ok((await assist('local:test',privateOnly)).ok,p.id);
      await load(out);
      assert.equal((await scan(true,false)).ok,false,p.id);
      assert.equal((await scan(false,true)).out,true,p.id);
      assert.match(await wc.executeJavaScript('document.body.innerText'),/回译 · Hello/);
      await load(html);
      assert.equal((await scan(false,true)).ok,false,p.id);
      assert.equal((await scan(true,true)).out,false,p.id);
      assert.equal(await wc.executeJavaScript('document.body.innerText.trim()'),'Hello');
      if(html.includes('data-direction')){
        await wc.executeJavaScript('document.querySelector("[data-direction]").dataset.direction="outgoing"');
        await until(()=>wc.executeJavaScript("!document.querySelector('[data-ht-inline]')"));
        assert.equal(await wc.executeJavaScript('document.body.innerText.trim()'),'你好');
        await load(html);
        const both={op:'scan',token:'stale',receiveSelector:p.inbound,sendSelector:p.outbound,inbound:p.inbound+','+p.outbound,outbound:p.outbound};
        assert.ok((await invokePage(wc,both)).ok);
        await wc.executeJavaScript('document.querySelector("[data-direction]").dataset.direction="outgoing"');
        assert.equal((await invokePage(wc,{op:'show',token:'stale',text:'你好',translation:'Hello',auto:true})).ok,false);
        assert.ok((await scan(true,true)).out);
        await load(html.replace('incoming','unknown'));
        assert.equal((await scan(true,true)).ok,false);
      }
      const lexical='<main role="main"><div data-lexical-editor="true" role="textbox" contenteditable="true" aria-label="发送消息"></div></main>';
      const input={
        facebook:lexical,messenger:lexical,instagram:lexical,
        twitter:'<div data-testid="dmComposerTextInput"><div contenteditable="true"></div></div>',
        xchat:'<div data-testid="dmComposerTextInput"><div contenteditable="true"></div></div>',
        tiktok:'<div data-e2e="message-input-area"><textarea></textarea></div>',
        'line-biz':'<div class="chat-input"><textarea></textarea></div>',
        'line-works':'<div class="write_area"><div contenteditable="true"></div></div>'
      }[p.id];
      if(input){
        if(input===lexical){
          await load(html.replace('data-direction="incoming"','data-is-self="false"'));
          assert.equal((await scan(true,true)).out,false);
          await load(html.replace('data-direction="incoming"','data-is-self="true"'));
          assert.equal((await scan(true,true)).out,true);
        }
        if(p.id==='tiktok'){
          await load(html.replace('data-direction="incoming"','data-is-self="false"').replace('chat-message-text','message-text'));
          assert.equal((await scan(true,true)).out,false);
          await wc.executeJavaScript("document.querySelector('[data-is-self]').dataset.isSelf='true'");
          assert.equal((await scan(true,true)).out,true);
          await load(html.replace('data-direction="incoming"','data-direction="incoming" data-is-self="true"'));
          assert.equal((await scan(true,true)).ok,false);
        }
        await load('<section data-chat-id="one">'+input+'</section>');
        const draft=()=>assist('local:test',{op:'translate',direction:'out',lang:'en',engine:'phrases',text:'你好'});
        const verify=()=>assist('local:test',{op:'verify',lang:'zh-CN',engine:'phrases',text:'Hello'});
        const insert=()=>assist('local:test',{op:'insert',text:'Hello'});
        const editor=`document.querySelector('textarea,[contenteditable]')`;
        const field=editor+(input.includes('textarea')?'.value':'.textContent');
        assert.equal((await draft()).text,'Hello');
        assert.equal((await verify()).text,'你好');
        await wc.executeJavaScript(field+'="draft"');
        assert.equal((await insert()).ok,false);
        assert.equal(await wc.executeJavaScript(field),'draft');
        await wc.executeJavaScript(field+'=""');
        await wc.executeJavaScript("document.querySelector('section').dataset.chatId='two'");
        assert.equal((await insert()).ok,false);
        assert.equal((await verify()).ok,false);
        assert.equal((await draft()).text,'Hello');
        assert.equal((await verify()).text,'你好');
        assert.equal((await insert()).ok,true);
        assert.equal(await wc.executeJavaScript(field),'Hello');
        assert.equal((await insert()).ok,false);
        console.log('PASS draft protection and reply insertion',p.id);
      }
      console.log('PASS separate incoming and outgoing',p.id);
    }
    if(['signal','telegram','whatsapp'].includes(p.id)){
      const account='local:test',entry={view,channel:p.id};
      const assist=createAssist({
        access:{current:()=>({scope:'test',local:true,accountIds:[account]}),revision:()=>1,can:()=>true},
        manager:{currentView:()=>entry},registry
      });
      const engine=withModel?'offline':'phrases';
      const request={op:'scan',mode:'both',engine,lang:'zh-CN'};
      if(p.id==='whatsapp'){
        await wc.executeJavaScript("document.getElementById('main').dataset.chatId='test@g.us'");
        assert.equal((await assist(account,{...request,direct:true,group:false})).ok,false);
        assert.equal((await assist(account,{...request,direct:false,group:true,lang:'en'})).ok,true);
        await assist(account,{op:'clear'});
        console.log('PASS direct and group gates');
      }
      const line=withModel?'The train will arrive tomorrow morning.':'Thank you';
      const incoming=html.replace('你好',line);
      await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html>'+incoming+incoming));
      assert.ok((await assist(account,request)).ok,p.id);
      assert.ok((await assist(account,request)).ok,p.id);
      assert.equal((await assist(account,request)).ok,false);
      const displayed=()=>wc.executeJavaScript("document.body.innerText");
      assert.ok((await displayed()).includes(line));
      assert.equal(await wc.executeJavaScript("document.querySelectorAll('[data-ht-inline=auto]').length"),2);
      await assist(account,{op:'mode',mode:'translation'});
      assert.ok(!(await displayed()).includes(line));
      assert.match(await displayed(),/[一-龥]/);
      await assist(account,{op:'clear'});
      assert.ok((await displayed()).includes(line));
      // Virtualized lists can keep the same text, message key and element across chats.
      await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><section data-chat-id="alpha" data-mid="42">'+html+'</section>'));
      const scan=token=>invokePage(wc,{op:'scan',inbound:p.inbound,token});
      const show=token=>invokePage(wc,{op:'show',token,auto:true,mode:'translation',text:'你好',translation:'Hello'});
      const switchPeer=peer=>wc.executeJavaScript("document.querySelector('section').dataset.chatId="+JSON.stringify(peer));
      assert.equal((await scan('old')).text,'你好');
      await switchPeer('beta');
      assert.equal((await show('old')).ok,false);
      assert.ok((await scan('new')).ok);
      assert.ok((await show('new')).ok);
      await switchPeer('gamma');
      assert.equal(await wc.executeJavaScript('document.body.innerText.trim()'),'你好');
      assert.ok((await scan('retry')).ok);
      await invokePage(wc,{op:'retry',token:'retry',delay:60000});
      assert.equal((await scan('wait')).ok,false);
      await wc.executeJavaScript("document.querySelector('section').dataset.mid='43'");
      assert.ok((await scan('reused')).ok);
      console.log('PASS same text, fresh conversation and retry isolation',p.id);
      const burst=Array.from({length:6},(_,i)=>'<div data-mid="'+i+'">'+incoming+'</div>').join('');
      await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<section data-chat-id="burst">'+burst+'</section>'));
      for(let i=0;i<6;i++)assert.ok((await assist(account,request)).ok);
      assert.equal((await assist(account,request)).ok,false);
      assert.equal(await wc.executeJavaScript("document.querySelectorAll('[data-ht-inline]').length"),6);
      await assist(account,{op:'mode',mode:'translation'});
      assert.ok(!(await displayed()).includes(line));
      await assist(account,{op:'clear'});
      assert.equal(await wc.executeJavaScript("document.querySelectorAll('[data-ht-inline]').length"),0);
      console.log('PASS six-message burst, translation only and restore',p.id);
      const editor={
        signal:'<div class="module-ConversationHeader__header">One</div><div class="module-composition-input__quill"><div class="ql-editor" contenteditable="true"></div></div>',
        telegram:'<div class="chat-info"><span class="peer-title">One</span></div><div id="editable-message-text" contenteditable="true"></div>',
        whatsapp:'<div id="main"><header><span dir="auto">One</span></header><footer><div role="textbox" contenteditable="true"></div></footer></div>'
      }[p.id];
      const action=(op,token='draft')=>invokePage(wc,{op,token,composer:p.composer,chatTitle:p.chatTitle});
      await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html>'+editor));
      assert.ok((await action('snapshot')).ok);
      assert.ok((await action('focus')).ok);
      await wc.executeJavaScript("document.body.dataset.chatId='second-peer-same-title'");
      assert.equal((await action('focus')).ok,false);
      assert.ok((await action('snapshot')).ok);
      await wc.executeJavaScript('document.querySelector('+JSON.stringify(p.chatTitle)+').textContent="Two"');
      assert.equal((await action('focus')).ok,false);
      assert.ok((await action('snapshot')).ok);
      await wc.executeJavaScript("document.querySelector('[contenteditable]').textContent='unsent'");
      assert.equal((await action('focus')).ok,false);
      await wc.executeJavaScript("document.querySelector('[contenteditable]').textContent=''");
      assert.ok((await action('focus')).ok);
      const reply=await assist(account,{op:'translate',direction:'out',engine,lang:'en',text:withModel?'我们明天上午在火车站见面。':'谢谢'});
      assert.ok(reply.ok);
      assert.match(reply.text,/[a-zA-Z]/);
      assert.ok((await assist(account,{op:'insert',text:reply.text})).ok);
      assert.equal(await wc.executeJavaScript("document.querySelector('[contenteditable]').textContent"),reply.text);
      assert.equal((await assist(account,{op:'insert',text:reply.text})).ok,false);
      console.log('PASS composer, draft and chat switch',p.id);
    }
    console.log('PASS auto fixture',p.id);
  }
  const telegram=active.find(p=>p.id==='telegram');
  if(telegram){
    const html='<div class="Message" data-message-id="1"><div class="text-content">你好</div></div><div class="Message own"><div class="text-content">out</div></div>';
    await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html>'+html));
    const scan=()=>invokePage(wc,{op:'scan',token:'a',inbound:telegram.inbound});
    assert.equal((await scan()).text,'你好');
    await invokePage(wc,{op:'retry',token:'a',delay:25});
    assert.equal((await scan()).ok,false);
    await wait(35);
    assert.equal((await scan()).text,'你好');
    await invokePage(wc,{op:'show',auto:true,token:'a',text:'你好',translation:'Hello',mode:'translation'});
    await wc.executeJavaScript("document.querySelector('.Message').dataset.messageId='2'");
    await until(()=>wc.executeJavaScript("!document.querySelector('[data-ht-inline]')"));
    assert.equal((await scan()).text,'你好');
    await wc.executeJavaScript("document.querySelector('.Message').classList.add('is-outgoing')");
    assert.equal((await scan()).ok,false);
    assert.equal((await wc.executeJavaScript('document.querySelectorAll('+JSON.stringify(telegram.outbound)+').length')),2);
    console.log('PASS Telegram A retry, own message exclusion and recycled row');
  }
  win.contentView.removeChildView(view);wc.close();
}
async function run(win){
  if(withModel)assert.equal(await win.webContents.executeJavaScript('haituo.brand.offlineChat'),true);
  await testBubbles(win);
  const js=code=>win.webContents.executeJavaScript(code);
  await js("(async()=>{const r=await HaituoAccess.enterLocal();if(!r.ok)throw Error(r.error);showApp()})()");
  if(await js("haituo.plugins.some(p=>p.id==='line'&&p.state==='ready')")){
    await js("selectAccount('local:line-1');if(!state.fxOpen)toggleFeature('basic-translate',true)");
    await until(()=>js("document.querySelector('#line-connect')?.disabled===false"));
    assert.equal(await js("document.querySelector('#chat-quick').hidden"),true);
    await js("document.querySelector('#chat-new').click();document.querySelector('#chat-text').value='多少钱？';document.querySelector('#chat-reply').click()");
    await until(()=>js("document.querySelector('#chat-answer').textContent==='How much is it?'"));
    assert.equal(await js("document.querySelector('#chat-insert').hidden"),true);
    await js("document.querySelector('#chat-verify').click()");
    await until(()=>js("document.querySelector('#chat-verified').textContent==='回译 · 多少钱？'"));
    assert.equal(await js("document.querySelector('#chat-answer').textContent"),'How much is it?');
    const pasteText=value=>js(`(()=>{
      const data=new DataTransfer();
      data.setData('text/plain',${JSON.stringify(value)});
      document.querySelector('#chat-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
    })()`);
    assert.ok(await js("document.querySelector('#chat-inbox').open"));
    await pasteText('Hello!');
    await until(()=>js("document.querySelector('#paste-answer').textContent==='你好'"));
    assert.equal(await js("document.querySelector('#chat-text').value"),'多少钱？');
    assert.equal(await js("document.querySelector('#chat-answer').textContent"),'How much is it?');
    await js("document.querySelector('#incoming-mode').value='translation';document.querySelector('#incoming-mode').dispatchEvent(new Event('change',{bubbles:true}))");
    assert.equal(await js("document.querySelector('#paste-source').hidden"),true);
    await pasteText('a'.repeat(4001));
    assert.equal(await js("document.querySelector('#paste-note').textContent.includes('4000')"),true);
    await pasteText('Hello!');
    await js("document.querySelector('#paste-reset').click()");
    assert.equal(await js("document.querySelector('#paste-result').hidden"),true);
    await js("selectPage('home')");
    console.log('PASS isolated pasted incoming translation and intact reply draft');
    console.log('PASS LINE manual panel without connecting to personal client');
  }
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
      assert.equal(await js("document.querySelector('#chat-draft').open"),false);
      assert.equal(await guest("localStorage.getItem('mock-login')"),null);
      await guest("localStorage.setItem('mock-login','"+acc.id+"');document.body.id='beforeReturn'");
      if(p.loginUrl){
        await js("document.querySelector('[data-webch=login]').click()");
        await until(()=>!wc.isLoading()&&wc.getURL()===p.loginUrl);
        await guest("getSelection().selectAllChildren(document.querySelector('#text'))");
        assert.equal(await js("haituo.channel.assist('"+acc.id+"',{op:'pick'}).then(r=>r.ok)"),false);
        assert.equal(BrowserWindow.getAllWindows().length,1);
        console.log('PASS fixed login destination and login translation guard',p.id);
      }
      await js("document.querySelector('[data-webch=home]').click()");
      await until(()=>!wc.isLoading()&&guest("!!document.querySelector('#text')&&!document.body.id"));
      assert.equal(await guest("localStorage.getItem('mock-login')"),acc.id);
      if(require('../src/login-route').isLoginRoute(wc.getURL())){
        const origin=p.id.startsWith('google-voice')?'https://voice.google.com':new URL(wc.getURL()).origin;
        await wc.loadURL(origin+'/fixture-chat');
      }
      if(p.loginUrl){
        await guest("document.querySelector('form').hidden=false;getSelection().selectAllChildren(document.querySelector('#text'))");
        assert.equal(await js("haituo.channel.assist('"+acc.id+"',{op:'pick'}).then(r=>r.ok)"),false);
        await guest("document.querySelector('form').hidden=true");
      }
      assert.equal(await js("document.querySelector('#chat-text').value"),'');
      await js(`(()=>{const input=document.querySelector('#incoming-lang');input.value='en';input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await guest("getSelection().selectAllChildren(document.querySelector('#text'))");
      if(['teams','slack','google-chat'].includes(p.id)){
        await js("document.querySelector('#chat-quick').click()");
        await until(()=>guest("document.querySelector('[data-ht-inline=manual]')?.textContent==='Hello, do you have time today?'"));
        await guest("getSelection().selectAllChildren(document.querySelector('#text'))");
      }
      await js("document.querySelector('#chat-pick').click()");
      await until(()=>js("document.querySelector('#chat-text').value==='你好，今天有时间吗？'"));
      await js("document.querySelector('#chat-read').click()");
      await until(()=>guest("document.querySelector('[data-ht-inline=manual]')?.textContent==='Hello, do you have time today?'"));
      assert.ok(await guest("document.querySelector('#text').offsetHeight>0"));
      await js(`(()=>{const input=document.querySelector('#incoming-mode');input.value='translation';input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await until(()=>guest("document.querySelector('#text').offsetHeight===0"));
      await guest("document.querySelector('#text').textContent='message edited'");
      await until(()=>guest("!document.querySelector('[data-ht-inline=manual]') && document.querySelector('#text').offsetHeight>0"));
      if(withModel)await js("if(document.querySelector('#chat-auto').checked)document.querySelector('#chat-auto').click()");
      if(acc.channel==='telegram-k'){
        await js("if(document.querySelector('#chat-back').checked)document.querySelector('#chat-back').click();document.querySelector('#chat-auto').click()");
        await js(`(()=>{
          const text=document.querySelector('#chat-text');
          document.querySelector('#chat-new').click();
          text.value='你好';text.dispatchEvent(new Event('input'));
        })()`);
        await wait(680);
        assert.equal(await js("document.querySelector('#chat-answer').textContent"),'');
        assert.equal(await js("document.querySelector('#chat-text').value"),'你好');
        await until(()=>guest("!!document.querySelector('.bubble [data-ht-inline]')"));
        assert.equal(await guest("document.querySelector('.bubble [data-ht-inline]').textContent"),'Thank you');
        assert.equal(await guest("!!document.querySelector('.is-out [data-ht-inline]')"),false);
        await js("document.querySelector('#chat-auto').click()");
        await until(()=>guest("!document.querySelector('.bubble [data-ht-inline]')"));
        await js("document.querySelector('#chat-back').click()");
        await until(()=>guest("document.querySelector('.is-out [data-ht-inline]')?.textContent==='回译 · Thank you'"));
      }
      const previewStart=Date.now();
      if(['whatsapp','telegram'].includes(p.id)){
        await js(`(()=>{
          document.querySelector('#chat-new').click();
          const preview=document.querySelector('#chat-preview'),text=document.querySelector('#chat-text');
          if(!preview.checked)preview.click();
          for(const value of ['你好','多少钱？']){text.value=value;text.dispatchEvent(new Event('input'));}
        })()`);
      }else await js("document.querySelector('#chat-new').click();document.querySelector('#chat-text').value='多少钱？';document.querySelector('#chat-reply').click()");
      await until(()=>js("document.querySelector('#chat-answer').textContent==='How much is it?'"));
      if(['whatsapp','telegram'].includes(p.id)){
        console.log('PREVIEW',p.id,Date.now()-previewStart,'ms');
        assert.equal(await js(`(()=>{
          const swap=document.querySelector('#chat-swap'),a=document.querySelector('#incoming-lang'),b=document.querySelector('#outgoing-lang');
          if(!swap.disabled)return false;
          a.value='zh-CN';a.dispatchEvent(new Event('change',{bubbles:true}));
          const original=[a.value,b.value];
          swap.click();
          const ok=a.value===original[1]&&b.value===original[0]&&a.value!==b.value;
          swap.click();
          return ok&&a.value===original[0]&&b.value===original[1];
        })()`),true);
        await js(`(()=>{
          const text=document.querySelector('#chat-text'),back=document.querySelector('#chat-back');
          if(back.checked)back.click();
          text.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true}));
        })()`);
        assert.equal(await js("document.querySelector('#chat-note').textContent"),'');
        await js(`(()=>{
          document.querySelector('#chat-back').click();
          document.querySelector('#chat-text').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',metaKey:true}));
        })()`);
        await until(()=>js("document.querySelector('#chat-answer').textContent==='How much is it?'"));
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
if(process.argv.includes('--fixtures-only')){
  app.whenReady().then(async()=>{
    const win=new BrowserWindow({show:false});
    await testBubbles(win);
    assert.ok(!win.isVisible());app.quit();
  }).catch(e=>{console.error(e);app.exit(1);});
  setTimeout(()=>app.exit(1),120000).unref();
  return;
}
app.once('browser-window-created',(_event,win)=>{
  app.on('browser-window-created',(_event,extra)=>{console.error('Unexpected window',extra.id,new Error().stack);app.exit(1);});
  win.hide();win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load',()=>run(win).then(()=>app.quit(),e=>{console.error(e);app.exit(1);}));
});
setTimeout(()=>app.exit(1),200000).unref();
// Hide the test host before creation so it never takes desktop focus.
const Module=require('node:module'),file=path.join(root,'main.js'),host=new Module(file);
host.filename=file;host.paths=Module._nodeModulePaths(root);
const source=fs.readFileSync(file,'utf8');
assert.ok(source.includes('new BrowserWindow({'));
host._compile(source.replace('new BrowserWindow({','new BrowserWindow({show:false,'),file);
