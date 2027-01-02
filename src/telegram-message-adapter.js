'use strict';
function describe(root,source,config,{document,window}){
 const peer=root.closest('[data-peer-id], [data-chat-id]') || document.querySelector('.bubbles[data-peer-id], .MessageList[data-chat-id]');
 let chatId=peer?.getAttribute('data-peer-id') || peer?.getAttribute('data-chat-id');
 if(!chatId){const match=window.location.hash.match(/^#(-?\d+)(?:$|[/?_])/);chatId=match?.[1];}
 const messageId=root.getAttribute('data-mid')||root.getAttribute('data-message-id')||root.id?.replace(/^message-/, '');
 if(!chatId||!/^-?\d+$/.test(chatId)||!messageId)return null;
 const clone=source.cloneNode(true);for(const node of clone.querySelectorAll('.time, .message-time, .MessageMeta, .reactions, [data-ht-telegram-translation]'))node.remove();
 for(const br of clone.querySelectorAll('br'))br.replaceWith('\n');
 for(const img of clone.querySelectorAll('img[alt]'))img.replaceWith(img.getAttribute('alt'));
 const sourceText=clone.textContent.trim();if(!sourceText)return null;
 return{key:chatId+':'+messageId,sourceText,payload:{chatId,messageId,sourceText,lang:config.lang}};
}
module.exports={describe};
