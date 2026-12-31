'use strict';
// Parent observes actual child exit and checks only PIDs reported by that child.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const executable=require('electron');
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const args=[...(process.getuid?.()===0?['--no-sandbox']:[]),path.join(__dirname,'channel-runtime-electron-child.js')];
const file=path.resolve('artifacts/runtime/process-evidence.json');fs.mkdirSync(path.dirname(file),{recursive:true});fs.rmSync(file,{force:true});
const child=spawn(executable,args,{env,stdio:['ignore','inherit','inherit']});
const timer=setTimeout(()=>{child.kill();console.error('Electron runtime parent watchdog expired');process.exitCode=1;},80000);
child.on('error',error=>{clearTimeout(timer);console.error(error);process.exitCode=1;});
child.on('exit',async(code,signal)=>{
 clearTimeout(timer);
 try{
  assert.equal(signal,null);assert.equal(code,0);const report=JSON.parse(fs.readFileSync(file,'utf8'));
  const alive=pid=>{try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}};
  let remaining=[];const end=Date.now()+5000;
  do{remaining=report.ownedPids.filter(alive);if(!remaining.length)break;await new Promise(resolve=>setTimeout(resolve,100));}while(Date.now()<end);
  report.remainingOwnedPids=remaining;report.parentObservedExit=true;fs.writeFileSync(file,JSON.stringify(report,null,2));
  assert.deepEqual(remaining,[],'Owned Electron processes must exit');
  console.log('PASS runtime process exit: 360 switches, no reloads, background websocket delivery, zero remaining measured app PIDs and fixture workers. Real accounts UNTESTED.');
 }catch(error){console.error(error);process.exitCode=1;}
});
