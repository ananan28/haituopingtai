'use strict';
const {localTranslate}=require('../../src/chat-language');

// One translation worker per view at a time. Rebuild every display from the
// current snapshot and never mutate a rendered row when an old task resolves.
function workspace(translate=localTranslate){
  let scope='',epoch=0,pending=false,busy=false,latest=[],visible=new Set();
  const cache=new Map();
  let recipient='',previewId=0;
  function reset(){
    scope='';epoch++;previewId++;recipient='';latest=[];visible.clear();cache.clear();
  }
  async function run(stamp,lang,engine,valid){
    if(busy)return;
    busy=true;
    try{
      while(stamp===epoch&&valid()){
        const job=latest.find(j=>!cache.has(j.source));
        if(!job)break;
        const current=()=>epoch===stamp&&valid()&&visible.has(job.source);
        let answer;
        try{answer=await translate(job.source,lang,engine,undefined,{background:true,current});}
        catch{answer=null;}
        if(!current())break;
        cache.set(job.source,{text:answer?.ok?answer.text:null,retry:answer?.ok?Infinity:Date.now()+15000});
        if(cache.size>64)cache.delete(cache.keys().next().value);
      }
    }finally{busy=false;}
  }
  async function handle(bridge,options,valid){
    if(!bridge?.integrated||!valid())return {error:'hidden'};
    const {op,peer,title,text,lang,engine,auto,back}=options||{};
    if(op==='stop'){reset();return {ok:true};}
    if(op==='preview'){
      const key=JSON.stringify([peer,title]);
      if(!peer||recipient!==key||!['phrases','offline'].includes(engine)||!['en','zh-CN'].includes(lang)||
         typeof text!=='string'||!text.trim()||text.length>4000)return {error:'invalid'};
      const version=++previewId;
      const current=()=>version===previewId&&valid()&&recipient===key;
      const result=await translate(text,lang,engine,undefined,{current});
      return current()?result:{error:'changed'};
    }
    if(pending)return {error:'busy'};
    pending=true;
    try{
      if(op==='choose'||op==='send'){
        if(typeof peer!=='string'||!/^\d{1,24}$/.test(peer)||typeof title!=='string'||!title.trim()||title.length>400)return {error:'changed'};
        if(op==='send'&&(typeof text!=='string'||!text.trim()||text.length>4000))return {error:'draft'};
        reset();
        const result=await bridge.workspace(op==='send'?{op,peer,title,text}:{op,peer,title});
        return valid()?result:{error:'hidden'};
      }
      if(op!=='view')return {error:'invalid'};
      const before=epoch;
      const data=await bridge.workspace({op:'view'});
      if(before!==epoch||!valid())return {error:'hidden'};
      if(data.error||!Array.isArray(data.rows)||!Array.isArray(data.contacts)){
        reset();return {error:data.error||'unavailable'};
      }
      const enabled=auto===true&&['en','zh-CN'].includes(lang)&&['phrases','offline'].includes(engine);
      const next=JSON.stringify([data.peer,data.title,enabled,back===true,lang,engine]);
      if(next!==scope){reset();scope=next;}
      recipient=data.canSend&&data.peer&&data.title?JSON.stringify([data.peer,data.title]):'';
      latest=[];
      for(const row of data.rows){
        if(!enabled||!row.text||row.text.length>2000||(row.out&&back!==true)||!/[a-z\u3400-\u9fff]/iu.test(row.text))continue;
        const saved=cache.get(row.text);
        if(saved?.retry<=Date.now())cache.delete(row.text);
        if(saved?.text)row.translation=saved.text;
        latest.unshift({source:row.text});
      }
      visible=new Set(latest.map(j=>j.source));
      if(enabled)void run(epoch,lang,engine,valid);
      data.unsupported=auto===true&&!enabled;
      return data;
    }finally{pending=false;}
  }
  return {reset,handle};
}
module.exports={workspace};
