'use strict';
const {localTranslate}=require('../../src/chat-language');

// A single volatile result per connection. Verify the visible line again after
// translation, and never write the text to logs, storage or a hosted provider.
function captions(translate=localTranslate){
  let generation=0,last,inFlight=false;
  function reset(){generation++;last=null;}
  async function poll(bridge,lang,engine,valid){
    if(!['offline','phrases'].includes(engine)||!['zh-CN','en'].includes(lang)){
      reset();return {error:'自动翻译支持离线中英翻译或内置中英短语。'};
    }
    if(inFlight||!bridge||!valid())return {};
    const stamp=generation;
    const current=()=>stamp===generation&&valid();
    inFlight=true;
    try{
      const source=(await bridge.read()).trim();
      if(!current())return {};
      if(!source||source.length>2000||!/[a-z\u3400-\u9fff]/iu.test(source)){
        last=null;return {};
      }
      if(last?.source===source&&last.lang===lang&&last.engine===engine&&last.until>Date.now())return last.value;
      last=null;
      const answer=await translate(source,lang,engine,undefined,{current,background:true});
      if(!current()||(await bridge.read()).trim()!==source||!current())return {};
      const value=answer?.ok?{source,translation:answer.text}:{source,error:answer?.error||'本机翻译暂不可用'};
      last={source,lang,engine,value,until:answer?.ok?Infinity:Date.now()+8000};
      return value;
    }finally{inFlight=false;}
  }
  return {poll,reset};
}
module.exports={captions};
