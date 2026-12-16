'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const brokers=new WeakMap();

// Only window placement is shared. A bridge restart must never reload a chat.
function createBroker(win,helper){
  const ports=new Map();
  let proc,retried=false;
  const broker={ports,send,close};
  function send(port,args){
    if(ports.get(port.pid)!==port||proc.stdin.destroyed)return;
    proc.stdin.write([port.pid,port.handle,...args].join(' ')+'\n');
  }
  function close(port){
    if(ports.get(port.pid)!==port)return;
    ports.delete(port.pid);
    if(!ports.size){
      if(brokers.get(win)===broker)brokers.delete(win);
      proc.stdin.end();
    }
  }
  function start(){
    const child=spawn(helper,[String(win.getNativeWindowHandle().readUInt32LE()),String(process.pid)],
      {windowsHide:true,stdio:['pipe','pipe','ignore']});
    proc=child;
    const current=()=>proc===child&&brokers.get(win)===broker;
    function stopped(){
      if(!current())return;
      if(child.exitCode===null&&!child.killed)child.kill();
      if(!retried&&!win.isDestroyed()){
        retried=true;
        try{
          start();
          for(const port of ports.values()){
            port.attached=false;
            send(port,[]);
          }
          return;
        }catch{/* Fall through if the replacement cannot start. */}
      }
      brokers.delete(win);
      for(const port of [...ports.values()])port.fail();
    }
    child.on('exit',stopped);child.on('error',stopped);child.stdin.on('error',stopped);
    createInterface({input:child.stdout}).on('line',line=>{
      if(!current())return;
      const [id,status]=line.trim().split(' ');
      const port=ports.get(Number(id));
      if(!port)return;
      if(status!=='attached')return port.fail();
      if(port.attached)return;
      port.attached=true;
      if(!port.readyOnce){
        port.readyOnce=true;
        port.ready();
      }else if(port.bounds)send(port,port.bounds);
    });
  }
  start();
  brokers.set(win,broker);
  return broker;
}
function attach(win,helper,handle,pid,ready,fail){
  const broker=brokers.get(win)||createBroker(win,helper);
  const port={pid,handle,ready,fail};
  broker.ports.set(pid,port);
  broker.send(port,[]);
  return {
    layout(args){
      if(port.attached&&port.bounds?.every((n,i)=>args[i]===n))return;
      port.bounds=args;
      if(port.attached)broker.send(port,args);
    },
    close:()=>broker.close(port)
  };
}
module.exports={attach};
