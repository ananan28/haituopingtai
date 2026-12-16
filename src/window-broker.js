'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const brokers=new WeakMap();
function attach(win,helper,handle,pid,ready,fail){
  let broker=brokers.get(win);
  if(!broker){
    const proc=spawn(helper,[String(win.getNativeWindowHandle().readUInt32LE()),String(process.pid)],
      {windowsHide:true,stdio:['pipe','pipe','ignore']});
    const ports=new Map();
    broker={ports,proc};
    brokers.set(win,broker);
    function stopped(){
      if(brokers.get(win)!==broker)return;
      brokers.delete(win);
      for(const port of [...ports.values()])port.fail();
    }
    proc.on('exit',stopped);proc.on('error',stopped);proc.stdin.on('error',stopped);
    createInterface({input:proc.stdout}).on('line',line=>{
      const [id,status]=line.trim().split(' ');
      const port=ports.get(Number(id));
      if(port)(status==='attached'?port.ready:port.fail)();
    });
  }
  const {ports,proc}=broker;
  const port={ready,fail};
  ports.set(pid,port);
  function send(args){
    if(ports.get(pid)===port&&!proc.stdin.destroyed)proc.stdin.write([pid,handle,...args].join(' ')+'\n');
  }
  send([]);
  return {layout:send,close(){
    ports.delete(pid);
    if(!ports.size){
      if(brokers.get(win)===broker)brokers.delete(win);
      proc.stdin.end();
    }
  }};
}
module.exports={attach};
