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
  assert.equal(await js("haituo.plugins.find(p=>p.id==='signal')?.state || 'absent'"), core ? 'absent' : 'ready');
  await js('(async()=>{ const r=await HaituoAccess.enterLocal(); if(!r.ok) throw Error(r.error); showApp(); })()');
  assert.ok(await js("document.querySelector('#acct-bar').getBoundingClientRect().bottom <= document.querySelector('#content').getBoundingClientRect().top"));
  assert.ok(await js("document.querySelector('#fx-panel').inert && document.querySelector('#fx-panel').offsetWidth === 0"));
  const filterIds = () => js("Array.from(document.querySelectorAll('#platform-filters button:not([hidden])'), b=>b.dataset.filter).join(',')");
  assert.equal(await filterIds(), core ? 'all' : 'all,signal,whatsapp,telegram');
  assert.equal(await js("Array.from(document.querySelectorAll('.acct-bar-right > button'), b=>b.id).join(',')"), 'refresh-btn,acct-add,account-settings');
  assert.ok(await js("Array.from(document.querySelectorAll('#platform-filters img')).every(img=>img.naturalWidth>0)"));
  const count = () => js("state.accounts.filter(a => a.channel === 'signal').length");
  assert.equal(await count(), core ? 0 : 2);
  if (core) {
    assert.equal(await js('state.accounts.length'),0);
    assert.equal(await js('haituo.plugins.length'),0);
    assert.ok(!fs.existsSync(path.join(root,'plugins')));
    await js("selectPage('appsettings')");
    assert.ok(await js("document.querySelector('#as-release') !== null"));
    assert.equal(windows,1);
    console.log('PASS single-window core, no plugins installed');
    return;
  }
  assert.ok(await js("state.accounts.some(a => a.channel === 'whatsapp')"));
  await js(`(() => {
    const [one,two] = document.querySelectorAll('#acct-chips [data-account]');
    const dataTransfer = new DataTransfer();
    one.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer}));
    two.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer}));
    renderAccounts();
  })()`);
  assert.equal(await js("document.querySelector('#acct-chips [data-account]').dataset.account"), 'local:telegram-k-1');
  assert.equal(await js("Platform.read('tab-order',[])[0]"), 'local:telegram-k-1');
  await js("selectPage('appsettings')");
  assert.equal(await js("document.querySelector('#as-signal').disabled"), core);
  for (const web of ['whatsapp','telegram']) {
    const channel = web === 'telegram' ? 'telegram-k' : web;
    const toggle = () => js("document.querySelector('#as-" + web + "').click()");
    const present = () => js("state.accounts.some(a => a.channel.startsWith('" + web + "'))");
    await toggle();
    await until(async () => !(await present()), 'hide ' + web);
    if (web === 'whatsapp') assert.ok(!(await filterIds()).includes('whatsapp'));
    assert.equal(await js("catalog().some(c=>c.id.startsWith('" + web + "'))"), false);
    assert.equal((await js("haituo.webchannels.open('local:" + channel + "-1','" + channel + "')")).ok, false);
    await toggle();
    await until(present, 'restore ' + web);
  }
  await js("document.querySelector('[data-idle=\"15\"]').click()");
  await until(async () => (await js("haituo.appSettings.get()")).settings.idleMinutes === 15, 'save idle setting');
  await js("document.querySelector('[data-idle=\"0\"]').click()");
  await until(async () => (await js("haituo.appSettings.get()")).settings.idleMinutes === 0, 'keep running');
  assert.equal(await js("document.querySelector('#acct-chips [data-account]').dataset.account"), 'local:telegram-k-1');
  console.log('PASS standard icon order, persisted drag order and channel filtering');
  console.log('PASS independent web controls and idle policy');
  {
    await js("selectAccount('local:signal-1')");
    await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'embedded Signal');
    const view = win.contentView.children.find(v => v.webContents?.getURL().endsWith('background.html'));
    let contents = view.webContents;
    await until(() => contents.executeJavaScript("!document.querySelector('.app-loading-screen--before-app-load') && !!document.body.innerText.trim()"), 'real Signal content');
    assert.equal((await js("haituo.adapters.signal.open('local:whatsapp-1')")).ok, false);
    await js("document.querySelector('[data-filter=signal]').click()");
    assert.equal(await js("document.querySelectorAll('#acct-chips [data-account]').length"), 2);
    await js("document.querySelector('[data-filter=all]').click()");
    assert.equal(await js("document.querySelectorAll('#acct-chips [data-account]').length"), 9);
    assert.equal(contents.isDestroyed(), false);
    const before = view.getBounds();
    assert.ok(before.width > 0);
    const stripWidth = await js("document.querySelector('#acct-bar').offsetWidth");
    await js("document.querySelector('#fx-rail-top [data-feature=other]').click()");
    await until(() => view.getBounds().width < before.width - 250, 'resize embedded view for tools');
    assert.equal(stripWidth, await js("document.querySelector('#acct-bar').offsetWidth"));
    assert.ok(view.getBounds().x + view.getBounds().width <=
      await js("Math.round(document.querySelector('#fx-panel').getBoundingClientRect().left)"));
    await js("document.querySelector('#fx-panel-close').click()");
    await until(() => view.getBounds().width === before.width, 'restore width without reopening');
    assert.equal(view.webContents, contents);
    console.log('PASS fixed account strip and inline tool resizing');
    await js("selectPage('home')");
    await until(() => !view.getVisible(), 'hide when switching away');
    await js("selectAccount('local:signal-1')");
    await until(() => view.getVisible(), 'reuse existing embedded view');
    assert.equal(await view.webContents.executeJavaScript('typeof window.startApp'), 'function');
    const databases = () => app.getAppMetrics().filter(p => p.name === 'Haituo Signal SQL');
    await until(() => databases().length === 1, 'isolated Signal database');
    const recover = async () => {
      await until(() => contents.isDestroyed(), 'old view released');
      await until(() => js("document.querySelector('[data-sig-status]')?.textContent === '会话中断'"), 'inline error');
      assert.equal(BrowserWindow.getAllWindows().length, 1);
      await js("document.querySelector('[data-sig=refresh]').click()");
      await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'inline recovery');
      contents = win.contentView.children.find(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()).webContents;
      await until(() => contents.executeJavaScript("!document.querySelector('.app-loading-screen--before-app-load') && !!document.body.innerText.trim()"), 'recovered content');
    };
    contents.forcefullyCrashRenderer();
    await recover();
    console.log('PASS renderer recovery');
    const db = databases()[0];
    assert.ok(db && db.pid !== process.pid && db.type === 'Utility');
    const first = contents;
    await js("selectAccount('local:signal-2')");
    const secondView = () => win.contentView.children.find(v => v.webContents !== first &&
      v.webContents?.getURL().endsWith('background.html') && v.getVisible());
    await until(() => !!secondView() && databases().length === 2, 'second account in separate SQL process');
    const other = secondView();
    const otherContents = other.webContents;
    assert.notEqual(otherContents.session, first.session);
    const otherPid = databases().find(p => p.pid !== db.pid).pid;
    await until(() => otherContents.executeJavaScript("!document.querySelector('.app-loading-screen--before-app-load') && !!document.body.innerText.trim()"), 'second account rendered');
    await js("selectAccount('local:signal-1')");
    await until(() => !other.getVisible() && win.contentView.children.some(v => v.webContents === first && v.getVisible()), 'return to first account');
    // Only stop this test app's own database child, never select by process name alone.
    const target = children.get(db.pid);
    assert.ok(target && target.pid === db.pid);
    assert.ok(target.kill());
    await recover();
    assert.ok(databases().some(p => p.pid === otherPid));
    assert.equal(otherContents.isDestroyed(), false);
    assert.equal(await otherContents.executeJavaScript('typeof window.startApp'), 'function');
    await js("selectAccount('local:signal-2')");
    await until(() => other.getVisible(), 'other view reused');
    assert.equal(other.webContents, otherContents);
    console.log('PASS database process recovery and unaffected second account');
    const released = await js('haituo.appSettings.release()');
    assert.equal(released.released, 1);
    assert.equal(released.total, 1);
    await until(() => databases().length === 1 && contents.isDestroyed(), 'release background only');
    assert.ok(other.getVisible() && !otherContents.isDestroyed());
    await js("selectPage('appsettings')");
    await until(() => js("!document.querySelector('#as-release').disabled"), 'show background count');
    await js("document.querySelector('#as-release').click()");
    await until(() => databases().length === 0 && otherContents.isDestroyed(), 'manual release');
    await js("selectAccount('local:signal-1')");
    await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'wake released account');
    contents = win.contentView.children.find(v => v.webContents?.getURL().endsWith('background.html')).webContents;
    console.log('PASS active view retained, background released and reopened');
    await js("selectPage('appsettings'); document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 0 && contents.isDestroyed(), 'release view');
    assert.equal((await js("haituo.adapters.signal.open('local:signal-1')")).ok, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'app-settings.json'))).signalEnabled, false);
    await js("document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 2, 'restore Signal');
    await js("selectAccount('local:signal-2')");
    await until(() => win.contentView.children.some(v => v.webContents?.getURL().endsWith('background.html') && v.getVisible()), 'reopen');
    await js("selectPage('appsettings'); document.querySelector('#as-signal').click()");
    await until(async () => (await count()) === 0, 'disable again');
    await until(() => databases().length === 0, 'all SQL processes released');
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
setTimeout(() => { console.error('Host timeout'); app.exit(1); }, 125000).unref();
const children = new Map();
const { utilityProcess } = require('electron');
const fork = utilityProcess.fork.bind(utilityProcess);
utilityProcess.fork = (...args) => {
  const child = fork(...args);
  child.once('spawn', () => {
    const pid = child.pid;
    children.set(pid, child);
    child.once('exit', () => children.delete(pid));
  });
  return child;
};
require(path.join(root, 'main.js'));
