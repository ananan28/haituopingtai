'use strict';
const {storageToken}=require('./channel-identity');
const {sourceHash}=require('./translation-store');
const PLATFORMS=new Set(['signal','telegram','telegram-k','telegram-a','discord','teams','zalo']);
// The caller supplies a binding from its verified sender registry, never from IPC data.
function createChannelTranslation({access,store,translate}){
 const pending=new Map();
 return async function request(binding,value){
  const identity=access.current(),revision=access.revision();
  if(!identity||identity.demo||!access.can('account')||!binding||!PLATFORMS.has(binding.channel)||binding.scope!==identity.scope||!identity.accountIds.includes(binding.accountId))throw new Error('Channel translation denied');
  if(!value||typeof value!=='object'||['accountId','scope','platform','portId'].some(key=>Object.hasOwn(value,key)))throw new Error('Renderer identity rejected');
  for(const [key,max] of [['chatId',512],['lang',64],['sourceText',100000]])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>max||value[key].includes('\0'))throw new Error('Invalid translation '+key);
  const language=require('../commercial-preferences').explicit(binding.scope,binding.accountId,value.chatId).receiveLanguage;
  if(language)value={...value,lang:language};
  const sourceRevision=sourceHash(value.sourceText);
  const address={accountId:storageToken(binding.scope,binding.channel+'-account',binding.accountId),platform:binding.channel,portId:binding.accountId,
   chatId:value.chatId,lang:value.lang,sourceHash:sourceRevision};
  const valid=()=>access.revision()===revision&&access.current()?.scope===binding.scope&&access.current()?.accountIds.includes(binding.accountId)&&access.can('account');
  const cached=store.get(address);if(cached)return{ok:true,text:cached.answer,cacheHit:true};
  if(identity.local||!access.can('translate'))throw new Error('Platform translation identity required');
  const key=JSON.stringify([address.accountId,address.platform,address.chatId,address.lang,sourceRevision,revision]);
  if(pending.has(key))return pending.get(key);
  if(pending.size>=32)throw new Error('Translation queue busy');
  const promise=(async()=>{
   const verdict=await access.authorize('translate');if(!verdict.ok||!valid()||!access.can('translate'))throw new Error('Translation identity changed');
   const result=await translate({scope:binding.scope,accountId:binding.accountId,conversationId:value.chatId,question:value.sourceText,language:value.lang,
    messageId:typeof value.messageId==='string'?value.messageId.slice(0,512):'',metadata:JSON.stringify({platform:binding.channel})});
   if(!valid()||!access.can('translate'))throw new Error('Translation identity changed');
   store.put({...address,sourceText:value.sourceText,sourceRevision,answer:result.text});store.flush();
   return{ok:true,text:result.text,provider:result.provider,cacheHit:false};
  })();
  pending.set(key,promise);promise.finally(()=>{if(pending.get(key)===promise)pending.delete(key);}).catch(()=>{});return promise;
 };
}
module.exports={createChannelTranslation};
