'use strict';
const specs={
 discord:['https://discord.com','[id^="chat-messages-"]','[id^="message-content-"]'],
 teams:['https://teams.microsoft.com','[data-mid], [data-message-id]','[data-tid="messageBodyContent"], [data-tid="message-body"]'],
 zalo:['https://chat.zalo.me','[id^="message-frame_"], [data-msg-id]','.text-message__text, .text-message .text']
};
function allowed(channel,url){
 const origin=new URL(url).origin;
 if(['telegram','telegram-k','telegram-a'].includes(channel))return origin==='https://web.telegram.org';
 return origin===specs[channel]?.[0]||(channel==='teams'&&origin==='https://teams.cloud.microsoft');
}
function adapterFor(location){
 const channel=Object.keys(specs).find(c=>allowed(c,location.href));
 if(!channel)return null;
 const [,rootSelector,sourceSelector]=specs[channel];
 return {rootSelector,sourceSelector,slotAttribute:'data-ht-chat-translation',configRoute:'telegram:translation:config',requestRoute:'telegram:translation:request',
 attributeFilter:['id','data-mid','data-msg-id','data-message-id','data-chat-id','data-thread-id','data-conversation-id'],
 describe(root,source,config){
  if(source.closest('[contenteditable=true],textarea,[role=textbox],[aria-hidden=true]'))return null;
  const attr=key=>root.closest('['+key+']')?.getAttribute(key);
  let chatId=attr('data-chat-id')||attr('data-thread-id')||attr('data-conversation-id');
  let messageId=root.getAttribute('data-mid')||root.getAttribute('data-message-id')||root.getAttribute('data-msg-id')||root.id;
  if(channel==='discord'){
   const match=root.id.match(/^chat-messages-(\d+)-(\d+)$/);
   if(!match||location.pathname.split('/')[3]!==match[1]||source.id!=='message-content-'+match[2])return null;
   [,chatId,messageId]=match;
  }
  if(!chatId||!messageId)return null;
  const clone=source.cloneNode(true);
  for(const node of clone.querySelectorAll('time,button,[aria-hidden=true],[data-ht-chat-translation],[contenteditable]'))node.remove();
  for(const br of clone.querySelectorAll('br'))br.replaceWith('\n');
  const sourceText=clone.textContent.trim();
  return sourceText?{key:JSON.stringify([chatId,messageId]),sourceText,payload:{chatId,messageId,sourceText,lang:config.lang}}:null;
 }};
}
module.exports={allowed,adapterFor};
