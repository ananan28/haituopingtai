'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const languages=new Set(['zh-CN','zh-TW','en','fr','de','es','pt','it','ru','uk','ja','ko','th','vi','id','ms','fil','hi','bn','ur','ar','fa','tr','he','nl','pl','sv','da','no','fi','cs','ro','el','hu','sk','bg','hr','sr','ta','te','sw']);
let filename=null,values=Object.create(null),defaults={sourceLanguage:'auto',receiveLanguage:'zh-CN',sendLanguage:'en',modelId:''};
const id=(scope,port,chat='')=>createHash('sha256').update(JSON.stringify([scope,port,chat])).digest('hex');
function init(directory){values=Object.create(null);filename=path.join(directory,'commercial-translation-preferences.json');try{const data=JSON.parse(fs.readFileSync(filename,'utf8'));if(data&&typeof data==='object'&&!Array.isArray(data))values=data}catch{} }
function get(scope,port,chat=''){return{...defaults,...values[id(scope,port)],...(chat?values[id(scope,port,chat)]:{})}}
function set(scope,port,chat,partial){if(!filename)throw Error('Preference storage unavailable');const allowed=['sourceLanguage','receiveLanguage','sendLanguage','modelId'];if(!partial||Object.keys(partial).some(k=>!allowed.includes(k)))throw Error('Invalid settings');for(const[k,v]of Object.entries(partial)){if(k==='modelId'){if(v!==''&&!/^[a-f0-9-]{36}$/i.test(v))throw Error('Invalid model')}else if(!(k==='sourceLanguage'&&v==='auto')&&!languages.has(v))throw Error('Invalid language')}
const key=id(scope,port,chat);const next={...values,[key]:{...values[key],...partial}};fs.mkdirSync(path.dirname(filename),{recursive:true});fs.writeFileSync(filename+'.tmp',JSON.stringify(next),{mode:0o600});fs.renameSync(filename+'.tmp',filename);values=next;return get(scope,port,chat)}
function policy(v){if(languages.has(v?.receiveLanguage))defaults.receiveLanguage=v.receiveLanguage;if(languages.has(v?.sendLanguage))defaults.sendLanguage=v.sendLanguage;}
function explicit(scope,port,chat=''){return{...values[id(scope,port)],...(chat?values[id(scope,port,chat)]:{})}}
module.exports={init,get,set,explicit,policy,languages:[...languages]};
