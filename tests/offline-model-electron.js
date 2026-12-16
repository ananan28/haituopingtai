'use strict';
// No platform logins, remote pages, credentials or visible windows.
const {app}=require('electron');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const assert=require('node:assert/strict');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-offline-model-')));
const {engineDirectory,offline}=require('../src/offline-chat');
async function run(){
  assert.ok(engineDirectory(),'Source models not found');
  const link='https://example.invalid/offer/123';
  const jobs=[
    ['The train will arrive tomorrow morning.\n'+link,'zh-CN',/[一-龥]/],
    ['我们明天上午在火车站见面。\n'+link,'en',/[a-z]/i],
    ['Please send the quotation by Friday.','zh-CN',/[一-龥]/],
    ['我会在周五前发给你。','en',/[a-z]/i]
  ];
  const results=await Promise.all(jobs.map(([text,target])=>offline(text,target)));
  for(const [i,[source,,expected]] of jobs.entries()){
    const result=results[i];
    assert.ok(result&&source!==result);
    assert.match(result.split('\n')[0],expected);
    if(i<2)assert.ok(result.endsWith('\n'+link));
  }
  assert.equal(await offline('Hello','fr'),null);
  assert.equal(await offline('1234','en'),'1234');
  console.log('PASS offline CPU model, two directions, concurrent requests, line breaks and URL',process.platform,process.arch);
}
app.whenReady().then(run).then(()=>app.quit(),e=>{console.error(e);app.exit(1);});
setTimeout(()=>app.exit(2),110000).unref();
