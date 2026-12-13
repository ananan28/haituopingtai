'use strict';
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('dist/selected/win-unpacked/resources/app.asar');
const id=process.env.HAITUO_PLUGINS;
assert.deepEqual(fs.readdirSync(path.join(root,'plugins')),[id]);
app.setPath('userData',fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ht-single-')));
app.disableHardwareAcceleration();
async function run(win){
  const js=code=>win.webContents.executeJavaScript(code);
  const plugins=await js('haituo.plugins');
  assert.equal(plugins.length,1);
  assert.equal(plugins[0].id,id);
  assert.equal(plugins[0].state,plugins[0].defaultEnabled===false?'disabled':'ready');
  await js("(async()=>{const r=await HaituoAccess.enterLocal();if(!r.ok)throw Error(r.error);showApp();})()");
  if(plugins[0].state==='disabled'){
    await js("selectPage('appsettings');document.querySelector('[data-plugin-id]').click()");
    for(let i=0;i<100 && !await js("state.accounts.length");i++)await new Promise(r=>setTimeout(r,25));
  }
  const accounts=await js('state.accounts.map(a=>a.id)');
  assert.ok(accounts.length);
  assert.deepEqual(accounts,plugins[0].local.map(a=>a.id));
  assert.ok(await js('state.accounts.every(a=>viewFor(a.channel)?.supports(a))'));
  await js("selectPage('appsettings')");
  assert.equal(await js("document.querySelectorAll('[data-plugin-id]').length"),1);
  assert.equal(BrowserWindow.getAllWindows().length,1);
  console.log('PASS standalone plugin',id,accounts.length,'local accounts');
}
app.once('browser-window-created',(_e,win)=>{
  win.hide();
  win.webContents.once('did-finish-load',()=>run(win).then(()=>app.quit(),e=>{console.error(e);app.exit(1);}));
});
setTimeout(()=>app.exit(1),30000).unref();
require(path.join(root,'main.js'));
