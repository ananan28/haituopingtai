'use strict';
// Exact, vetted phrases only. No fuzzy substitutions for amounts or addresses.
const pairs=[
  ['你好','Hello'],['您好','Hello'],['早上好','Good morning'],['晚上好','Good evening'],
  ['下午好','Good afternoon'],['晚安','Good night'],['再见','Goodbye'],['明天见','See you tomorrow'],
  ['最近怎么样？','How are you?'],['我很好，谢谢。','I am fine, thank you.'],
  ['你好，今天有时间吗？','Hello, do you have time today?'],['今天有时间吗？','Do you have time today?'],
  ['在吗？','Are you there?'],['可以现在打电话吗？','Can I call you now?'],
  ['谢谢','Thank you'],['非常感谢','Thank you very much'],['不客气','You are welcome'],
  ['很高兴认识你','Nice to meet you'],['稍等一下','One moment, please'],['请稍等','Please wait'],
  ['好的','OK'],['没问题','No problem'],['对不起','Sorry'],['收到','Got it'],
  ['请发一下图片。','Please send a photo.'],['有货吗？','Is it in stock?'],['有现货','In stock'],
  ['多少钱？','How much is it?'],['请发一下报价。','Please send a quote.'],
  ['可以便宜一点吗？','Can you offer a discount?'],['最低起订量是多少？','What is the minimum order quantity?'],
  ['什么时候发货？','When will you ship it?'],['已经发货了。','It has already shipped.'],
  ['运费是多少？','How much is shipping?'],['请确认收货地址。','Please confirm the shipping address.'],
  ['明天可以发货。','We can ship tomorrow.'],['请发一下物流单号。','Please send the tracking number.'],
  ['我会尽快回复你。','I will get back to you as soon as possible.'],['我需要确认一下。','I need to check.']
];
const norm=text=>text.trim().toLowerCase().replace(/[，,。.!！?？\s]+/gu,'');
const lookup=new Map();
for(const [zh,en] of pairs){
  if(!lookup.has('zh-CN:'+norm(en)))lookup.set('zh-CN:'+norm(en),zh);
  lookup.set('en:'+norm(zh),en);
}
const languages=new Set(['zh-CN','en','fr','es','de','ja','ko','vi','th','ru','pt','id','ar']);
// Use loopback directly. No proxy, browser cookies or redirect handling.
function loopback(url,options){
  return new Promise((resolve,reject)=>{
    const req=require('node:http').request(url,{method:options.method,headers:options.headers,agent:false},res=>{
      const parts=[];
      let size=0;
      res.on('error',reject);
      res.on('data',part=>{
        size+=part.length;
        if(size>128*1024)return req.destroy(Error('oversized response'));
        parts.push(part);
      });
      res.on('end',()=>resolve({ok:res.statusCode===200,json:async()=>JSON.parse(Buffer.concat(parts).toString('utf8'))}));
    });
    const timeout=setTimeout(()=>req.destroy(Error('translation timeout')),15000);
    req.on('close',()=>clearTimeout(timeout));
    req.on('error',reject);
    req.end(options.body);
  });
}
async function localTranslate(text,lang,engine,request=loopback,options){
  if(!languages.has(lang))throw Error('language');
  if(engine==='phrases'){
    const answer=lookup.get(lang+':'+norm(text));
    return answer?{ok:true,text:answer,provider:'本机短语库'}:{ok:false,error:'短语库没有匹配，请使用本机翻译服务或平台翻译。'};
  }
  if(engine==='offline'){
    const phrase=lookup.get(lang+':'+norm(text));
    const answer=phrase||await require('./offline-chat').offline(text,lang,options);
    return answer?{ok:true,text:answer,provider:'离线中英翻译'}:{ok:false,error:'离线翻译失败，请缩短消息或切换翻译服务。'};
  }
  if(engine!=='local')throw Error('engine');
  try{
    const response=await request('http://127.0.0.1:5000/translate',{
      method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({q:text,source:'auto',target:lang==='zh-CN'?'zh':lang,format:'text'})
    });
    if(!response.ok)throw Error('response');
    const answer=(await response.json()).translatedText;
    if(typeof answer!=='string'||!answer.trim()||answer.length>20000)throw Error('invalid');
    return {ok:true,text:answer,provider:'本机 LibreTranslate'};
  }catch{return {ok:false,error:'本机 LibreTranslate 未响应或不支持该语言，请检查 127.0.0.1:5000。'};}
}
module.exports={languages,localTranslate};
