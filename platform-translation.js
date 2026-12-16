'use strict';
const {createHash,randomUUID}=require('node:crypto');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fields=v=>[v.accountId,v.conversationId,v.messageId||'',v.metadata||'',v.question,v.language];
function requestId(scope,v){
  const hex=digest([scope,...fields(v)]).slice(0,32);
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
// Share the history ceiling across every plugin. Interactive jobs never queue here.
const backlog=[];
let running=0;
async function history(fn){
  if(running>=12)await new Promise(resolve=>backlog.push(resolve));
  else running++;
  try{return await fn();}
  finally{if(backlog.length)backlog.shift()();else running--;}
}
const rotation=new Map();
function createTranslator({getClient,access}){
  return async value=>{
    const identity=access.current(),revision=access.revision();
    const valid=()=>identity&&!identity.demo&&!identity.local&&access.can('translate')&&
      identity.scope===value.scope&&identity.accountIds.includes(value.accountId)&&
      revision===access.revision()&&access.current()?.scope===identity.scope;
    if(!valid())throw Error('Platform identity required');
    const purpose=value.purpose||'history';
    const key=requestId(identity.scope,value);
    const manual=purpose==='manual';
    const body={requestId:manual?randomUUID():key,accountId:value.accountId,conversationId:value.conversationId,
      messageId:value.messageId||'',metadata:value.metadata||'',question:value.question,language:value.language,purpose};
    if(manual)body.rotation=((rotation.get(key)||0)+1)%1000000;
    const binding=digest(fields(body));
    const execute=async()=>{
      if(!valid())throw Error('Identity changed');
      const client=getClient();
      if(!client)throw Error('Platform service not configured');
      const {data,error}=await client.functions.invoke('platform-translate',{body});
      if(!valid()||binding!==digest(fields(value)))throw Error('Translation target changed');
      if(error||!data?.ok||data.binding!==binding||data.requestId!==body.requestId||
         typeof data.text!=='string'||!data.text.trim()||typeof data.provider!=='string')throw Error('Platform translation failed');
      if(manual){
        rotation.delete(key);rotation.set(key,body.rotation);
        if(rotation.size>256)rotation.delete(rotation.keys().next().value);
      }
      return {text:data.text,provider:data.provider};
    };
    return purpose==='history'?history(execute):execute();
  };
}
module.exports={createTranslator,requestId};
