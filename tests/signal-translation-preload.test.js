'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const {parseHTML}=require('linkedom');
const {install}=require('../signal/translation-preload');const pause=ms=>new Promise(r=>setTimeout(r,ms));
function fixture(enabled=true){
 const {window,document}=parseHTML('<html><body><div data-message-id="m1"><div class="module-message__text">Original</div></div></body></html>');window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
 const calls=[],replies=[];const dispose=install({window,document,ipc:{invoke:async(name,value)=>{if(name.endsWith('config'))return{enabled,lang:'zh-CN'};calls.push(value);return new Promise(resolve=>{replies.push(resolve);});}}});
 return{document,calls,dispose,reply:(index,value)=>replies[index](value)};
}
test('Signal translation slot preserves original text, deduplicates mutations and ignores recycled nodes',async()=>{
 const f=fixture();try{await pause(25);assert.equal(f.calls.length,1);assert.equal(f.document.querySelector('.module-message__text').textContent,'Original');assert.equal(f.calls[0].messageId,'m1');assert.equal(f.calls[0].sourceRevision,undefined,'Signal source text is obtained from host SQL, not scraped from rich-text DOM');
 const root=f.document.querySelector('[data-message-id]');root.setAttribute('data-message-id','m2');root.querySelector('.module-message__text').textContent='New source';await pause(35);assert.equal(f.calls.length,2);
 f.reply(0,{ok:true,text:'Stale translation'});await pause(10);assert.equal(root.querySelector('[data-ht-signal-translation]').textContent,'翻译中…');
 f.reply(1,{ok:true,text:'New translation'});await pause(25);assert.equal(root.querySelectorAll('[data-ht-signal-translation]').length,1);assert.equal(root.querySelector('[data-ht-signal-translation]').textContent,'New translation');assert.equal(f.calls.length,2);
 }finally{f.dispose();}
});
test('unconfigured/local Signal accounts never request translations or alter message markup',async()=>{
 const f=fixture(false);try{await pause(30);assert.equal(f.calls.length,0);assert.equal(f.document.querySelector('[data-ht-signal-translation]'),null);}finally{f.dispose();}
});

test('copy excludes the added translation slot and retains the original text',async()=>{
 const f=fixture();try{await pause(25);f.reply(0,{ok:true,text:'Translated fixture'});await pause(10);
 const root=f.document.querySelector('[data-message-id]');const window=f.document.defaultView;
 window.getSelection=()=>({rangeCount:1,getRangeAt:()=>({cloneContents:()=>{const fragment=f.document.createDocumentFragment();fragment.append(root.cloneNode(true));return fragment;}})});
 const data=new Map();const event=new window.Event('copy',{bubbles:true,cancelable:true});event.clipboardData={setData:(key,value)=>data.set(key,value)};root.dispatchEvent(event);
 assert.equal(data.get('text/plain'),'Original');assert.ok(!data.get('text/html').includes('Translated fixture'));
 }finally{f.dispose();}
});
