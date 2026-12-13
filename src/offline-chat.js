'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');

// Private pipe to the packaged CPU worker. One request at a time, no open port.
function createOffline(directory){
  let active,waiting=0,queue=Promise.resolve(),idle;
  function stop(proc){
    if(proc!==active)return;
    clearTimeout(idle);
    active=null;
    proc.lines.close();
    proc.child.kill();
    proc.finish?.(null);
  }
  function start(){
    const child=spawn(path.join(directory,'HaituoTranslate.exe'),[],{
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
  return {
    async translate(text,target){
      if(!['en','zh-CN'].includes(target)||waiting>=4||!text||text.length>4000)return null;
      waiting++;
      try{
        queue=queue.then(()=>run(text,target)).catch(()=>null);
        const value=await queue;
        return typeof value==='string'&&value.trim()&&value.length<=20000?value:null;
      }finally{waiting--;}
    },
    close(){if(active)stop(active);}
  };
}
let worker;
async function offline(text,target){
  if(!require('../package.json').offlineChat||path.basename(path.dirname(__dirname))!=='app.asar')return null;
  if(!worker){
    worker=createOffline(path.resolve(__dirname,'../../translation-engine'));
    require('electron').app.once('will-quit',()=>worker.close());
  }
  return worker.translate(text,target);
}
module.exports={offline,createOffline};
