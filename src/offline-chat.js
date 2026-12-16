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
async function offline(text,target){
  const directory=worker?null:engineDirectory();
  if(!worker&&!directory)return null;
  if(!worker){
    worker=createOffline(directory);
    require('electron').app.once('will-quit',()=>worker.close());
  }
  return worker.translate(text,target);
}
module.exports={offline,createOffline,engineDirectory};
