'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {storageToken}=require('./channel-identity');

function instanceRoot(base,scope,channel,id){
  return path.join(base,'web',storageToken(scope,channel,id).slice(0,40));
}
function present(file){
  try{fs.statSync(file);return true;}
  catch(error){if(error.code==='ENOENT')return false;throw error;}
}
function modeFor({platform,requested,local,instance,profiles=[],exists=present}){
  if(!requested||!local||!['win32','darwin'].includes(platform))return 'embedded';
  // If both profiles exist, the explicit launch mode selects between them.
  if(exists(instance))return 'instance';
  return profiles.some(exists)?'embedded':'instance';
}
function useInstance(app,identity,channel,id,partition,extra=[]){
  if(!identity.local||!app.commandLine?.hasSwitch('isolated-accounts'))return false;
  const base=app.getPath('userData');
  return modeFor({platform:process.platform,requested:true,local:true,
    instance:instanceRoot(base,identity.scope,channel,id),
    profiles:[path.join(app.getPath('sessionData'),'Partitions',partition.slice('persist:'.length)),...extra]
  })==='instance';
}
function runtimeInfo(view){
  return {mode:view.browserPid?'instance':'embedded',chromium:process.versions.chrome,electron:process.versions.electron};
}
module.exports={instanceRoot,modeFor,useInstance,runtimeInfo};
