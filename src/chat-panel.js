'use strict';
const ChatPanel=(()=>{
  const languages={'zh-CN':'简体中文',en:'English',fr:'Français',es:'Español',de:'Deutsch',ja:'日本語',ko:'한국어',vi:'Tiếng Việt',th:'ไทย',ru:'Русский',pt:'Português',id:'Indonesia',ar:'العربية'};
  const panels=new WeakMap();
  const offline=window.haituo.brand?.offlineChat===true;
  function preferences(acc){
    const saved=Platform.read('incoming-display',{},acc.id);
    return {lang:'zh-CN',mode:'both',out:'en',auto:!!acc.local&&offline&&saved.engine!=='local',preview:!!acc.local&&offline&&saved.engine!=='local',...saved,
      ...(!acc.local?{auto:saved.platformAuto===true,preview:false}:{}),
      engine:saved.engine==='local'?'local':offline&&saved.engine!=='phrases'?'offline':'phrases'};
  }
  let timer,scanGeneration=0;
  function syncAuto(acc){
    clearTimeout(timer);
    const generation=++scanGeneration;
    if(!acc||acc.demo||!pluginFor(acc.channel)?.inbound||!Access.can('basic-translate'))return;
    if(!acc.local&&(!Access.can('translate')||pluginFor(acc.channel).incoming))return;
    const prefs=preferences(acc);
    if(!acc.local&&prefs.auto!==true)return;
    if(!prefs.auto&&!(prefs.back!==false&&pluginFor(acc.channel).outbound))return;
    const current=()=>generation===scanGeneration&&state.view==='account'&&activeAccount()===acc&&Access.account(acc.id);
    async function tick(){
      if(!current())return;
      const result=await window.haituo.channel.assist(acc.id,{op:'scan',incoming:prefs.auto===true,back:prefs.back!==false,group:prefs.group!==false,direct:prefs.direct!==false,lang:prefs.lang,mode:prefs.mode,engine:acc.local?prefs.engine:'platform'}).catch(()=>null);
      if(!current())return;
      const status=document.getElementById('chat-auto-status');
      if(status&&result?.error)status.textContent=result.error+' · 原文已保留';
      if(status&&result?.ok)status.textContent=result.out?'已完成发送回译':'已自动翻译来信';
      timer=setTimeout(tick,result?.ok||result?.skipped?(acc.local?35:100):700);
    }
    timer=setTimeout(tick,100);
  }
  function mount(panel){
    const choices=Object.entries(languages).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('');
    panel.innerHTML=`<div class="fx-block">
      <div class="fx-block-title" id="chat-account"></div>
      <label class="fx-field"><span>收到的消息</span><select class="fx-select" id="incoming-mode">
        <option value="both">双语 · 原文＋译文</option><option value="translation">单语 · 仅译文</option></select></label>
      <div class="chat-languages">
      <label class="fx-field"><span>收到后译为</span><select class="fx-select" id="incoming-lang">${choices}</select></label>
      <button id="chat-swap" class="hp-ghost" type="button" aria-label="交换接收和回复语言" title="交换接收和回复语言">⇄</button>
      <label class="fx-field"><span>回复译为</span><select class="fx-select" id="outgoing-lang">${choices}</select></label>
      </div>
      <label class="fx-field" id="chat-engine-wrap"><span>本机翻译</span><select class="fx-select" id="chat-engine">
        ${offline?'<option value="offline">离线中英翻译</option>':''}<option value="phrases">内置中英短语</option><option value="local">LibreTranslate · 本机服务</option></select></label>
      <label id="chat-auto-wrap"><input id="chat-auto" type="checkbox"> 自动翻译可见消息</label>
      <div id="chat-scope">
        <label><input type="checkbox" id="chat-direct"> 私聊</label>
        <label><input type="checkbox" id="chat-group"> 群聊</label>
        <label><input type="checkbox" id="chat-back"> 发送回译</label>
        <p class="fx-note">只选一种时，无法识别类型的会话暂停自动翻译。关闭发送回译同时停用输入自动翻译。</p>
      </div>
      <p class="fx-note" id="chat-route" hidden>开启自动翻译后，可见消息会发送至平台，按原文字符扣费，发送回译也会消耗额度。历史消息由主模型及同型号接口优先处理，其他模型与备用接口并行分流。实时输入单独处理。</p>
      <p class="fx-note" id="chat-auto-status" role="status"></p>
      <label id="chat-preview-wrap"><input id="chat-preview" type="checkbox"> 输入回复时自动预览译文</label>
      <p class="fx-note" id="chat-capability"></p>
      <p class="fx-note" id="incoming-help"></p>
    </div>
    <div class="fx-block" id="chat-tools">
      <div class="chat-actions">
        <button class="hp-ghost" type="button" id="chat-pick">读取选中文字</button>
        <button class="hp-primary" type="button" id="chat-quick">翻译选中文字</button>
      </div>
      <details id="chat-inbox" hidden>
        <summary>粘贴来信即译</summary>
        <textarea class="fx-textarea" id="chat-paste" aria-label="粘贴来信即译" rows="2" placeholder="在这里粘贴一条来信，保留回复草稿"></textarea>
        <div id="paste-result" hidden><p dir="auto" id="paste-source"></p><p dir="auto" id="paste-answer"></p></div>
        <p role="status" class="fx-note" id="paste-note"></p>
        <div class="chat-actions"><button class="hp-ghost" type="button" id="paste-reset">清空来信</button></div>
      </details>
      <details id="chat-draft"><summary>展开翻译输入栏</summary>
      <label class="fx-field"><span>消息原文或回复草稿</span><textarea class="fx-textarea" id="chat-text" rows="3" maxlength="4000" placeholder="粘贴消息，或输入要翻译的回复"></textarea></label>
      <div class="chat-actions"><button type="button" class="hp-primary" id="chat-read">翻译收到的消息</button>
      <button type="button" class="hp-ghost" id="chat-reply" title="开启发送回译时可按 Ctrl 或 ⌘ 加回车翻译，不会发送">翻译回复</button></div>
      <p class="fx-note" role="status" id="chat-note"></p>
      <div id="chat-result" hidden>
        <p id="chat-original" dir="auto"></p>
        <p id="chat-answer" dir="auto"></p>
        <p class="fx-note" role="status" id="chat-verified" dir="auto"></p>
        <div class="chat-actions">
        <button class="hp-ghost" type="button" id="chat-verify" hidden>回译核对</button>
        <button class="hp-ghost" type="button" id="chat-copy">复制译文</button>
        <button class="hp-primary" type="button" id="chat-insert">填入空白输入框</button></div>
      </div>
      </details>
      <div class="chat-actions"><button class="hp-ghost" type="button" id="chat-new">写新回复</button><button class="hp-ghost" type="button" id="chat-clear">清除译文</button></div>
    </div>`;
    const el=id=>panel.querySelector('#'+id);
    const auto=el('chat-auto'),mode=el('incoming-mode'),lang=el('incoming-lang'),out=el('outgoing-lang'),engine=el('chat-engine');
    const source=el('chat-text'),note=el('chat-note'),answer=el('chat-answer'),original=el('chat-original');
    const preview=el('chat-preview'),back=el('chat-back'),direct=el('chat-direct'),group=el('chat-group'),draft=el('chat-draft');
    let account,token,epoch=0,direction,debounce,busy=false,composing=false;
    const inbox=el('chat-inbox'),paste=el('chat-paste'),pasteNote=el('paste-note');
    let pasteEpoch=0;
    function resetPaste(){
      pasteEpoch++;
      paste.value=pasteNote.textContent=el('paste-source').textContent=el('paste-answer').textContent='';
      el('paste-result').hidden=true;
    }
    paste.onpaste=async e=>{
      e.preventDefault();
      if(!active()||!account.local)return;
      const text=e.clipboardData?.getData('text/plain')||'';
      resetPaste();
      if(!text.trim()||text.length>4000){pasteNote.textContent='请粘贴 1 至 4000 字，超长消息请分段。';return;}
      const stamp=pasteEpoch;
      pasteNote.textContent='翻译中…';
      const result=await call({op:'paste',text,lang:lang.value,engine:engine.value});
      if(stamp!==pasteEpoch||!active())return;
      pasteNote.textContent=result.ok?'':result.error;
      el('paste-source').textContent=text;
      el('paste-answer').textContent=result.ok?result.text:'';
      el('paste-source').hidden=result.ok&&mode.value==='translation';
      el('paste-result').hidden=false;
    };
    paste.onbeforeinput=e=>e.preventDefault();
    function clear(){
      el('chat-verified').textContent='';
      clearTimeout(debounce);epoch++;token=null;direction=null;note.textContent='';answer.textContent='';original.textContent='';
      el('chat-result').hidden=true;
      for(const button of panel.querySelectorAll('button'))button.disabled=false;
    }
    function renderMode(){
      el("chat-swap").disabled=lang.disabled||lang.value===out.value;
      el('paste-source').hidden=mode.value==='translation'&&!!el('paste-answer').textContent;
      original.hidden=direction==='in' && mode.value==='translation';
      source.hidden=direction==='in' && mode.value==='translation' && !!answer.textContent;
      source.closest('label').hidden=source.hidden;
    }
    function help(){
      const limited=account?.local && engine.value!=='local';
      for(const select of [lang,out]){
        for(const choice of select.options)choice.disabled=limited && !['zh-CN','en'].includes(choice.value);
        if(select.selectedOptions[0]?.disabled)select.value=select===lang?'zh-CN':'en';
      }
      el('incoming-help').textContent=!account?'请先打开一个账号。':account.demo?'演示会话使用预置译文。':
        account.local?(engine.value==='offline'?'中英互译在此电脑上完成。右栏输入回复，核对译文后手动发送。':engine.value==='phrases'?'仅匹配中英常用短语，例如“你好”和“多少钱？”。':'需先启动 127.0.0.1:5000 的翻译服务。'):
        '点击翻译会将输入内容传给平台翻译服务，可能消耗额度。';
    }
    function refresh(acc){
      inbox.hidden=!acc?.local||!!acc.demo;
      if(account!==acc){resetPaste();inbox.open=!!acc&&!!pluginFor(acc.channel)?.manualOnly;account=acc;draft.open=false;composing=false;clear();source.value='';}
      const prefs=acc && preferences(acc);
      mode.value=prefs?.mode==='translation'?'translation':'both';
      lang.value=Object.hasOwn(languages,prefs?.lang)?prefs.lang:'zh-CN';
      out.value=Object.hasOwn(languages,prefs?.out)?prefs.out:'en';
      engine.value=prefs?.engine||'phrases';
      mode.disabled=!acc;
      lang.disabled=out.disabled=!acc||!!acc.demo;
      el('chat-engine-wrap').hidden=!acc?.local;
      el('chat-auto-wrap').hidden=!acc||!!acc.demo||!pluginFor(acc.channel)?.inbound;
      auto.checked=prefs?.auto===true;
      preview.checked=prefs?.preview===true;
      back.checked=prefs?.back!==false;
      direct.checked=prefs?.direct!==false;group.checked=prefs?.group!==false;
      preview.disabled=!back.checked;
      el('chat-route').hidden=!acc||acc.demo||acc.local;
      el('chat-scope').hidden=!acc||!!acc.demo||!pluginFor(acc.channel)?.outbound;
      el('chat-preview-wrap').hidden=!acc?.local;
      const plugin=acc&&pluginFor(acc.channel);
      el('chat-capability').textContent=!acc?.local?'':[
        plugin?.inbound?'未识别的消息可选中文字翻译。':'选中一段聊天文字，点击下方按钮翻译。',
        plugin?.composer?'':'回复译文请复制到聊天框。'
      ].join('');
      el('chat-auto-status').textContent='';
      el('chat-account').textContent=acc?.name || '聊天翻译';
      el('chat-pick').hidden=!!plugin?.manualOnly;
      el('chat-quick').hidden=!acc?.local||!!plugin?.manualOnly;
      if(plugin?.manualOnly)el('chat-capability').textContent='在右栏粘贴文字翻译，回复译文请手动复制。';
      el('chat-tools').hidden=!acc||!!acc.demo;
      help();renderMode();
    }
    panels.set(panel,refresh);
    function active(){
      return account && activeAccount()===account && state.view==='account' && Access.can('basic-translate');
    }
    function call(payload){
      return window.haituo.channel.assist(account.id,payload).catch(()=>({ok:false,error:'渠道暂时不可用'}));
    }
    panel.addEventListener('change',e=>{
      if(!active()||![mode,lang,out,engine,auto,preview,direct,group,back].includes(e.target))return;
      help();
      preview.disabled=!back.checked;
      const prefs={back:back.checked,direct:direct.checked,group:group.checked,mode:mode.value,lang:lang.value,out:out.value,engine:engine.value,auto:auto.checked,platformAuto:!account.local&&auto.checked,preview:preview.checked};
      if(!Platform.write('incoming-display',prefs,account.id)){refresh(account);return showGlobalToast('无法保存设置');}
      if(e.target===lang||e.target===engine)resetPaste();
      if(e.target===preview){clearTimeout(debounce);if(!preview.checked&&busy){clear();renderMode();}return;}
      el('chat-auto-status').textContent='';
      if(e.target!==mode){clear();}
      renderMode();
      content.dataset.incoming=prefs.mode;
      if(account.demo)return;
      syncAuto(account);
      if(e.target!==out)call({op:e.target===mode?'mode':'clear',mode:prefs.mode});
      if(pluginFor(account.channel)?.incoming && [mode,lang,group,direct,back,auto].includes(e.target)){
        window.haituo.webchannels.incoming(account.id,prefs).catch(()=>showGlobalToast('请重新打开该账号'));
      }
    });
    function scheduleReply(){
      clear();renderMode();
      if(!active()||!account.local||!back.checked||!preview.checked||composing||!source.value.trim())return;
      const stamp=epoch;
      const check=()=>{
        if(stamp!==epoch||!active()||!back.checked||!preview.checked||composing)return;
        if(busy){debounce=setTimeout(check,150);return;}
        run('chat-reply').catch(()=>{if(active())note.textContent='预览失败，请手动翻译。';});
      };
      debounce=setTimeout(check,260);
    }
    source.oncompositionstart=()=>{composing=true;clearTimeout(debounce);};
    source.oncompositionend=()=>{composing=false;scheduleReply();};
    source.oninput=scheduleReply;
    source.onkeydown=e=>{
      if(e.key!=='Enter'||!(e.ctrlKey||e.metaKey)||e.repeat||e.isComposing||composing||busy||!back.checked)return;
      e.preventDefault();
      el('chat-reply').click();
    };
    async function run(action){
      if(!active()||account.demo)return;
      clearTimeout(debounce);
      const stamp=++epoch;
      const valid=()=>stamp===epoch && active();
      if(action==='chat-swap'){
        [lang.value,out.value]=[out.value,lang.value];
        lang.dispatchEvent(new Event('change',{bubbles:true}));
        return;
      }
      if(action==='chat-new'){draft.open=true;source.value='';clear();renderMode();source.focus();return;}
      if(action==='chat-clear'){resetPaste();if(auto.checked||back.checked){back.checked=false;auto.checked=false;auto.dispatchEvent(new Event('change',{bubbles:true}));}source.value='';clear();renderMode();await call({op:'clear'});return;}
      if(action==='chat-verify'&&account.local&&direction==='out'){
        const check=el('chat-verified');
        check.textContent='回译中…';
        const result=await call({op:'verify',text:answer.textContent,lang:lang.value,engine:engine.value});
        if(valid())check.textContent=result.ok?'回译 · '+result.text:result.error;
        return;
      }
      el('chat-verified').textContent='';
      if(action==='chat-copy'){
        const result=await window.haituo.clipboard.write(answer.textContent);
        if(valid())note.textContent=result.ok?'已复制，请在聊天窗口粘贴并确认发送。':'复制失败';
        return;
      }
      if(action==='chat-insert'){
        const result=await call({op:'insert',text:answer.textContent});
        if(valid())note.textContent=result.ok?'已填入，请核对收件人和译文后手动发送。':result.error;
        return;
      }
      if(action==='chat-pick'||action==='chat-quick'){
        if(action==='chat-quick'&&(!account.local||busy))return;
        draft.open=true;
        const result=await call({op:'pick'});
        if(!valid())return;
        clear();renderMode();source.value=result.ok?result.text:'';
        token=result.token;
        if(action==='chat-quick'&&result.ok)return run('chat-read');
        note.textContent=result.ok?'请核对选中的文字，再点击翻译。':result.error;
        return;
      }
      const text=source.value.trim();
      if(!text){note.textContent='请先读取或输入消息。';return;}
      const retry=!!answer.textContent&&original.textContent===text&&direction===(action==='chat-reply'?'out':'in');
      direction=action==='chat-reply'?'out':'in';
      el('chat-result').hidden=true;
      el('chat-read').disabled=el('chat-reply').disabled=el('chat-quick').disabled=el('chat-pick').disabled=true;
      note.textContent='翻译中…';
      if(direction==='out')token=null;
      const started=performance.now();
      busy=true;
      const result=await call({op:'translate',text,direction,token,retry,lang:direction==='in'?lang.value:out.value,mode:mode.value,engine:engine.value}).finally(()=>{busy=false;});
      if(!valid())return;
      el('chat-read').disabled=el('chat-reply').disabled=el('chat-quick').disabled=el('chat-pick').disabled=false;
      answer.textContent=result.ok?result.text:'';
      original.textContent=text;
      el('chat-result').hidden=!result.ok;
      el('chat-verify').hidden=!account.local||direction!=='out'||!back.checked||lang.value===out.value;
      el('chat-insert').hidden=direction!=='out'||!pluginFor(account.channel)?.composer;
      note.textContent=!result.ok?result.error:result.provider+' · '+Math.round(performance.now()-started)+' 毫秒 · '+(direction==='out'?'请核对译文，手动发送。':result.inline?'已显示在消息旁。':'译文仅显示在右栏。');
      renderMode();
    }
    panel.onclick=e=>{
      const id=e.target.closest('button')?.id;
      if(id==='paste-reset'){resetPaste();paste.focus();return;}
      if(id)run(id).catch(()=>{note.textContent='操作失败，请重试。';});
    };
  }
  return {mount,syncAuto,preferences,refresh:(panel,account)=>panels.get(panel)?.(account)};
})();
