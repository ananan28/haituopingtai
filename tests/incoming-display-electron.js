'use strict';
const {app} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const wait = require('node:timers/promises').setTimeout;
app.setPath('userData',fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ht-display-')));
app.disableHardwareAcceleration();
async function run(win) {
  const js = code => win.webContents.executeJavaScript(code);
  await js(`(async()=>{
    const result=await HaituoAccess.enterDemo('owner');
    if (!result.ok) throw Error(result.error);
    showApp();
    selectAccount('demo:wa-lea');
    document.querySelector('#account-settings').click();
  })()`);
  for (let i=0;i<60 && !await js("!!document.querySelector('.em-tr')");i++) await wait(100);
  const visible = () => js(`getComputedStyle(document.querySelector('.em-msg:not(.is-out) .em-bubble:has(+ .em-tr)')).display !== 'none'`);
  const mode = () => js("document.querySelector('#incoming-mode').value");
  assert.equal(await mode(),'both');
  assert.ok(await visible());
  await js(`(()=>{
    const select=document.querySelector('#incoming-mode');
    select.value='translation';
    select.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  assert.equal(await visible(),false);
  assert.ok(await js("document.querySelector('.em-tr').offsetHeight>0"));
  assert.ok(await js("getComputedStyle(document.querySelector('.em-msg.is-out .em-bubble')).display!=='none'"));
  await js("selectAccount('demo:wa-group')");
  assert.equal(await mode(),'both');
  await js("selectAccount('demo:wa-lea')");
  assert.equal(await mode(),'translation');
  console.log('PASS incoming display, outgoing unchanged, separate account preferences');
}
app.once('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',()=>run(win).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);}));
});
setTimeout(()=>app.exit(1),25000).unref();
require('../main.js');
