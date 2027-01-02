'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const {describe}=require('../src/telegram-message-adapter');const {register}=require('../src/telegram-translation-ipc');const {sourceHash}=require('../src/translation-store');
test('Telegram K and A use stable peer/message keys and exclude time metadata from source',()=>{
 for(const [html,selector] of [
 ['<div class="bubbles" data-peer-id="-100123"><div class="bubble" data-mid="42"><div class="message">Original<span class="time">10:30</span></div></div></div>','.message'],
 ['<div class="MessageList" data-chat-id="123"><div class="Message" id="message-42"><div class="text-content">Original<span class="MessageMeta">10:30</span></div></div></div>','.text-content']]){
 const {document,window}=parseHTML(html);const source=document.querySelector(selector),root=source.parentNode;
 const value=describe(root,source,{lang:'zh-CN'},{document,window});assert.equal(value.sourceText,'Original');assert.equal(value.payload.messageId,'42');assert.equal(value.payload.lang,'zh-CN');assert.ok(value.key.endsWith(':42'));
 assert.ok(source.textContent.includes('10:30'),'source DOM must not be mutated');
 }
});
test('unknown chat identities never create translation requests',()=>{
 const {document}=parseHTML('<div class="bubble" data-mid="42"><div class="message">Original</div></div>');const source=document.querySelector('.message');
 assert.equal(describe(source.parentNode,source,{lang:'zh'},{document,window:{location:{hash:'#@unverified-name'}}}),null);
});
test('Telegram host verifies exact bound frame/origin and rejects renderer account overrides',async()=>{
 const handlers=new Map();let calls=0;const frame={url:'https://web.telegram.org/k/'},wc={mainFrame:frame};
 const entry={channel:'telegram-k',scope:'server:a',accountId:'port',view:{webContents:wc}};
 const identity={scope:'server:a',accountIds:['port'],local:false,demo:false};
 register({app:{},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},access:{current:()=>identity,revision:()=>1,can:()=>true,authorize:async()=>({ok:true})},
 resolve:()=>entry,store:{get:()=>null,put(){},flush(){}},getClient:()=>({}),translate:async input=>{calls++;assert.equal(input.accountId,'port');return{text:'Fixture answer',provider:'fixture'};}});
 const event={sender:wc,senderFrame:frame},value={chatId:'123',messageId:'42',lang:'zh',sourceText:'Original',sourceRevision:sourceHash('Original')};
 const config=handlers.get('telegram:translation:config')(event);assert.equal(config.enabled,true);
 const result=await handlers.get('telegram:translation:request')(event,value);assert.equal(result.text,'Fixture answer');assert.equal(calls,1);
 await assert.rejects(handlers.get('telegram:translation:request')(event,{...value,accountId:'other'}));
 await assert.rejects(handlers.get('telegram:translation:request')({...event,senderFrame:{url:frame.url}},value));
 frame.url='https://web.telegram.org.evil.test/k/';await assert.rejects(handlers.get('telegram:translation:request')(event,value));assert.equal(calls,1);
});
