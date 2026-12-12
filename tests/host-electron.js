'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const core = process.argv.includes('--test-core');
const root = core ? path.resolve(__dirname, '../dist/core/win-unpacked/resources/app.asar') : process.argv.includes('--test-full') ? path.resolve(__dirname, '../dist/win-unpacked/resources/app.asar') : path.resolve(__dirname, '..');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'haituo-host-'));
app.setPath('userData', directory);
app.disableHardwareAcceleration();
let windows = 0;
let win;
const js = code => win.webContents.executeJavaScript(code);
async function until(check, label) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await delay(100);
  }
  throw Error('Timeout: ' + label);
}
async function run() {
  assert.equal(await js('haituo.signalState'), core ? 'absent' : 'ready');
  await js('(async()=>{ const r=await HaituoAccess.enterLocal(); if(!r.ok) throw Error(r.error); showApp(); })()');
  const count = () => js("state.accounts.filter(a => a.channel === 'signal').length");
  assert.equal(await count(), core ? 0 : 2);
  assert.ok(await js("state.accounts.some(a => a.channel === 'whatsapp')"));
  await js("selectPage('appsettings')");
  assert.equal(await js("document.querySelector('#as-signal').disabled"), core);
  if (core) {
    assert.ok(!fs.existsSync(path.join(root, 'signal')));
    assert.equal(await js("catalog().some(c=>c.id==='signal')"), false);
  } else {
    await js("selectAccount('local:signal-1')");
    await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'embedded Signal');
    const view = win.contentView.children.find(v => v.webContents?.getURL().endsWith('background.html'));
    const contents = view.webContents;
    await until(() => contents.executeJavaScript("!document.querySelector('.app-loading-screen--before-app-load') && !!document.body.innerText.trim()"), 'real Signal content');
    assert.equal((await js("haituo.signal.open('local:whatsapp-1')")).ok, false);
    assert.ok(view.getBounds().width > 0);
    await js("selectPage('home')");
    await until(() => !view.getVisible(), 'hide when switching away');
    await js("selectAccount('local:signal-1')");
    await until(() => view.getVisible(), 'reuse existing embedded view');
    assert.equal(await view.webContents.executeJavaScript('typeof window.startApp'), 'function');
    await js("selectPage('appsettings'); document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 0 && contents.isDestroyed(), 'release view');
    assert.equal((await js("haituo.signal.open('local:signal-1')")).ok, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'app-settings.json'))).signalEnabled, false);
    await js("document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 2, 'restore Signal');
    await js("selectAccount('local:signal-2')");
    await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'reopen');
    await js("selectPage('appsettings'); document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 0, 'disable again');
    assert.ok(await js("state.accounts.some(a => a.channel === 'telegram-k')"));
    assert.equal(win.contentView.children.filter(v => v.webContents?.getURL().endsWith('background.html')).length, 0);
  }
  assert.equal(windows, 1);
  assert.equal(BrowserWindow.getAllWindows().length, 1);
  console.log('PASS single-window host', core ? 'core archive' : 'Signal off/on/off');
}
app.on('browser-window-created', (_e, w) => {
  windows++;
  if (win) return;
  win = w;
  win.hide();
  win.webContents.setBackgroundThrottling(false);
  win.webContents.once('did-finish-load', () => {
    run().then(() => app.quit(), error => { console.error(error); app.exit(1); });
  });
});
setTimeout(() => { console.error('Host timeout'); app.exit(1); }, 65000).unref();
require(path.join(root, 'main.js'));
