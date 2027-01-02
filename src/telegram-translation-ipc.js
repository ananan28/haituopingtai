'use strict';
const {createChannelTranslation}=require('./channel-translation');
const {sourceHash,init}=require('./translation-store');
function register({app,ipcMain,access,resolve,store=init(app),translate,getClient=()=>require('../auth').getClient()}){
 const request=createChannelTranslation({access,store,translate:translate || require('../platform-translation').createTranslator({access,getClient})});
 function binding(event){
  const entry=resolve(event),identity=access.current();
  if(!entry||!['telegram','telegram-k','telegram-a','discord','teams','zalo'].includes(entry.channel)||!identity||identity.demo||identity.scope!==entry.scope||!access.can('account')||!identity.accountIds.includes(entry.accountId))throw new Error('Telegram sender denied');
  const wc=entry.view?.webContents;if(!wc||event.sender!==wc||event.senderFrame!==wc.mainFrame)throw new Error('Telegram frame denied');
  if(!require('./chat-adapter').allowed(entry.channel,event.senderFrame.url))throw new Error('Telegram origin denied');
  return entry;
 }
 ipcMain.handle('telegram:translation:config',event=>{const entry=binding(event);return{enabled:!access.current().local&&access.can('translate')&&Boolean(getClient()),lang:require('../commercial-preferences').get(access.current().scope,entry.accountId).receiveLanguage};});
 ipcMain.handle('telegram:translation:request',async(event,value)=>{
  const entry=binding(event);
  if(!value||typeof value.sourceText!=='string'||sourceHash(value.sourceText)!==value.sourceRevision)throw new Error('Telegram source revision mismatch');
  return request(entry,value);
 });
}
module.exports={register};
