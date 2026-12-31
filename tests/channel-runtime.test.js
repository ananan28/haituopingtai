'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { ChannelRuntime } = require('../src/channel-runtime');
const wait = () => new Promise(resolve => setImmediate(resolve));
function gate() { let resolve; const promise = new Promise(r => {resolve=r;}); return {promise,resolve}; }
function fixture(runtime, id, channel, window, dispose) {
  let dead=false, visible=false, throttled, boundsCalls=0, closeCount=0;
  const wc = Object.assign(new EventEmitter(), {id,isDestroyed:()=>dead,
    getOSProcessId:()=>1000+id, setBackgroundThrottling:v=>{throttled=v;},
    close(){closeCount++;dead=true;wc.emit('destroyed');}});
  const view={webContents:wc,setVisible:v=>{visible=v;},setBounds:()=>{boundsCalls++;}};
  window ||= {isDestroyed:()=>false,contentView:{removeChildView(){}}};
  let revoked=0;
  runtime.register({view,window,channel,accountId:'account-'+id,scope:'test',
    onRelease:()=>{revoked++;},dispose,workerIds:()=>channel==='signal'?[42]:[]});
  return {wc,window,visible:()=>visible,throttled:()=>throttled,boundsCalls:()=>boundsCalls,
    closeCount:()=>closeCount,revoked:()=>revoked};
}
test('one visible account across providers; rapid switching does not recreate or close sessions', async()=>{
 const r=new ChannelRuntime(),a=fixture(r,1,'whatsapp'),b=fixture(r,2,'signal',a.window),c=fixture(r,3,'telegram',a.window);
 for(let i=0;i<100;i++){for(const x of [a,b,c]){r.setVisible(x.wc.id,true);assert.equal([a,b,c].filter(x=>x.visible()).length,1);}}
 assert.equal(a.closeCount()+b.closeCount()+c.closeCount(),0);
 assert.equal(a.throttled(),true);assert.equal(b.throttled(),true);assert.equal(c.throttled(),false);
 assert.equal(r.entries.size,3);
 await r.shutdown();assert.equal(r.entries.size,0);assert.equal(r.pendingCleanup.size,0);
});
test('background host visibility restores only the selected account; repeated layout is coalesced',async()=>{
 const r=new ChannelRuntime(),a=fixture(r,1,'whatsapp'),b=fixture(r,2,'signal',a.window);
 r.setVisible(1,true);r.setHostVisible(a.window,false);assert.equal(a.visible(),false);assert.equal(a.throttled(),true);
 r.setVisible(2,true);assert.equal(b.visible(),false);
 r.setHostVisible(a.window,true);assert.equal(a.visible(),false);assert.equal(b.visible(),true);
 for(let i=0;i<100;i++)r.setBounds(2,{x:0,y:0,width:800,height:600});assert.equal(b.boundsCalls(),1);
 await r.shutdown();
});
test('startup queue is bounded and deduplicated; closing a host cancels its queued work',async()=>{
 const r=new ChannelRuntime({maxStarting:2}),g=gate(),window={};let started=0;
 const run=k=>r.run('signal',k,async()=>{started++;await g.promise;return k;},window);
 const a=run('a'),b=run('b'),c=run('c');const cancelled=assert.rejects(c,/cancelled/);
 assert.equal(a,run('a'));await wait();assert.equal(started,2);assert.equal(r.snapshot().queued,1);
 await r.releaseWindow(window);await cancelled;g.resolve();await Promise.all([a,b]);await r.drain();assert.equal(started,2);
 await r.shutdown();await assert.rejects(run('d'),/closing/);
});
test('sleep revokes authority immediately and awaits asynchronous worker termination',async()=>{
 const r=new ChannelRuntime(),g=gate();const a=fixture(r,1,'signal',null,()=>g.promise);
 const closing=r.release(1);assert.equal(a.revoked(),1);assert.equal(r.entries.size,0);assert.equal(r.pendingCleanup.size,1);
 let done=false;closing.then(()=>{done=true;});await wait();assert.equal(done,false);
 g.resolve();await closing;assert.equal(done,true);assert.equal(r.pendingCleanup.size,0);assert.equal(a.closeCount(),1);
});
test('crash releases its own worker without touching another provider',async()=>{
 const r=new ChannelRuntime();let disposed=0;const a=fixture(r,1,'signal',null,()=>{disposed++;});const b=fixture(r,2,'telegram',a.window);
 let gone;r.on('channel-gone',ev=>{gone=ev;});a.wc.emit('render-process-gone',{}, {reason:'crashed'});await r.drain();
 assert.equal(disposed,1);assert.equal(gone.channel,'signal');assert.equal(r.entries.size,1);assert.equal(b.closeCount(),0);
 await r.shutdown();
});
test('quit waits for worker cleanup, flushes once, and permits the final quit event',async()=>{
 const r=new ChannelRuntime(),app=new EventEmitter(),g=gate();let quits=0,flushes=0,prevented=0;
 app.quit=()=>{quits++;const event={preventDefault(){prevented++;}};app.emit('before-quit',event);};
 r.bindApp(app,{flush:()=>{flushes++;},timeoutMs:1000});fixture(r,1,'signal',null,()=>g.promise);
 app.emit('before-quit',{preventDefault(){prevented++;}});await wait();assert.equal(quits,0);assert.equal(r.accepting,false);
 g.resolve();await wait();assert.equal(quits,1);assert.equal(flushes,1);assert.equal(prevented,1);assert.equal(r.lastShutdown,'clean');
});
test('quit deadline handles an unresponsive cleanup without an indefinite hang',async()=>{
 const r=new ChannelRuntime(),app=new EventEmitter(),g=gate();let quits=0;app.quit=()=>{quits++;};
 r.bindApp(app,{timeoutMs:15});fixture(r,1,'signal',null,()=>g.promise);
 app.emit('before-quit',{preventDefault(){}});await new Promise(resolve=>setTimeout(resolve,30));
 assert.equal(quits,1);assert.equal(r.lastShutdown,'timeout');g.resolve();await r.drain();
});
test('diagnostics are host-authorized and contain metrics, not message content or database keys',async()=>{
 const r=new ChannelRuntime(),app=new EventEmitter();app.getAppMetrics=()=>[{pid:123,type:'GPU',cpu:{percentCPUUsage:2},memory:{workingSetSize:1000},secret:'excluded'}];
 let handler;r.bindApp(app,{ipcMain:{handle:(_name,fn)=>{handler=fn;}},authorized:event=>event.trusted});
 fixture(r,1,'signal');assert.equal(handler({trusted:false}).ok,false);const report=handler({trusted:true});
 assert.equal(report.channels[0].pid,1001);assert.deepEqual(report.channels[0].workerThreadIds,[42]);assert.equal(report.processes[0].workingSetKB,1000);
 assert.equal(JSON.stringify(report).includes('secret'),false);await r.shutdown();
});
