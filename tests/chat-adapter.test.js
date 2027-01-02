'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{parseHTML}=require('linkedom');
const {allowed,adapterFor}=require('../src/chat-adapter');
for(const [channel,url,root,body] of [
 ['discord','https://discord.com/channels/@me/44','id="chat-messages-44-19"','id="message-content-19"'],
 ['teams','https://teams.cloud.microsoft/','data-mid="19"','data-tid="messageBodyContent"'],
 ['zalo','https://chat.zalo.me/','data-msg-id="19"','class="text-message__text"']
])test(channel+' message isolation',()=>{
 const location=new URL(url),a=adapterFor(location);
 assert.ok(allowed(channel,url));assert.ok(!allowed(channel,'https://login.microsoftonline.com'));
 assert.ok(!allowed(channel,'https://'+location.hostname+'.example.org'));
 const {document}=parseHTML('<main data-chat-id="44"><div '+root+'><span '+body+'>hello<time>12</time></span></div></main>');
 const r=document.querySelector(a.rootSelector),s=r.querySelector(a.sourceSelector);
 assert.deepEqual(a.describe(r,s,{lang:'zh'}).payload,{chatId:'44',messageId:'19',sourceText:'hello',lang:'zh'});
 s.setAttribute('contenteditable','true');assert.equal(a.describe(r,s,{}),null);
 s.removeAttribute('contenteditable');r.parentNode.removeAttribute('data-chat-id');location.pathname='/channels/@me/45';assert.equal(a.describe(r,s,{}),null);
});
