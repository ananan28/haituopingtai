'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');

// Private pipe to the packaged CPU worker. One request at a time, no open port.
function sourcePython(){
  const exe=process.env.HAITUO_CHAT_PYTHON;
  return process.defaultApp && path.basename(path.dirname(__dirname))!=='app.asar' &&
    exe && path.isAbsolute(exe) ? exe : null;
}
// Keep a single model in memory. Leave four waiting slots for interactive work.
function createQueue(run){
  const input=[],history=[];
  let busy=false,closed=false,burst=0;
  async function drain(){
    if(busy)return;
    busy=true;
    try{
      while(!closed&&(input.length||history.length)){
        const immediate=input.length&&(!history.length||burst<3);
        const job=(immediate?input:history).shift();
        try{
          if(job.current&&!job.current()){job.resolve(null);continue;}
          burst=immediate?Math.min(3,burst+1):0;
          const value=await run(job.text,job.target);
          job.resolve(!closed&&(!job.current||job.current())?value:null);
        }catch{job.resolve(null);}
      }
    }finally{busy=false;burst=0;}
  }
  return {
    enqueue(text,target,{background=false,current}={}){
      if(closed||input.length+history.length>=(background?12:16))return Promise.resolve(null);
      return new Promise(resolve=>{
        (background?history:input).push({text,target,current,resolve});
        void drain();
      });
    },
    close(){
      closed=true;
      for(const job of [...input.splice(0),...history.splice(0)])job.resolve(null);
    }
  };
}
function createOffline(directory){
  let active,idle;
  function stop(proc){
    if(proc!==active)return;
    clearTimeout(idle);
    active=null;
    proc.lines.close();
    proc.child.kill();
    proc.finish?.(null);
  }
  function start(){
    const python=sourcePython();
    const args=python?[path.join(__dirname,'../scripts/local-chat.py'),'--models',directory]:[];
    const child=spawn(python||path.join(directory,'HaituoTranslate.exe'),args,{
      cwd:directory,windowsHide:true,stdio:['pipe','pipe','ignore']
    });
    const proc={child,lines:createInterface({input:child.stdout})};
    child.on('error',()=>stop(proc));
    child.on('exit',()=>stop(proc));
    child.stdin.on('error',()=>stop(proc));
    proc.lines.on('line',line=>{
      try{proc.finish?.(JSON.parse(line).text);}catch{stop(proc);}
    });
    return proc;
  }
  function run(text,target){
    clearTimeout(idle);
    const proc=active ||= start();
    return new Promise(resolve=>{
      const timer=setTimeout(()=>stop(proc),25000);
      proc.finish=value=>{
        proc.finish=null;
        clearTimeout(timer);
        if(active===proc)idle=setTimeout(()=>stop(proc),90000).unref();
        resolve(value);
      };
      proc.child.stdin.write(JSON.stringify({text,target})+'\n');
    });
  }
  const queue=createQueue(run);
  return {
    async translate(text,target,options){
      if(!['en','zh-CN'].includes(target)||!text||text.length>4000)return null;
      const value=await queue.enqueue(text,target,options);
      return typeof value==='string'&&value.trim()&&value.length<=20000?value:null;
    },
    close(){queue.close();if(active)stop(active);}
  };
}
// Source runs may opt into an already installed worker, without an app build.
function engineDirectory(){
  if(path.basename(path.dirname(__dirname))==='app.asar')
    return require('../package.json').offlineChat?path.resolve(__dirname,'../../translation-engine'):null;
  const dir=process.env.HAITUO_CHAT_ENGINE;
  const python=sourcePython();
  if(!process.defaultApp||(!python&&process.platform!=='win32')||!dir||!path.isAbsolute(dir))return null;
  const files=['HaituoTranslate.exe',...['en_zh','zh_en'].flatMap(name=>
    ['sentencepiece.model','model/model.bin','model/config.json','model/shared_vocabulary.json'].map(f=>name+'/'+f))];
  if(python)files[0]=python;
  try{return files.every(f=>require('node:fs').statSync(path.resolve(dir,f)).isFile())?dir:null;}
  catch{return null;}
}
let worker;
async function offline(text,target,options){
  const directory=worker?null:engineDirectory();
  if(!worker&&!directory)return null;
  if(!worker){
    worker=createOffline(directory);
    require('electron').app.once('will-quit',()=>worker.close());
  }
  return worker.translate(text,target,options);
}
module.exports={createQueue,offline,createOffline,engineDirectory};
