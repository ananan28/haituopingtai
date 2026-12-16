'use strict';
// 海拓管理 Signal 子视图。只有当前绑定的视图能响应渲染器或数据库进程退出事件。
const { WebContentsView, ipcMain, app } = require('electron');
const path = require('node:path');
const signal = require('./index.js');
const {useInstance,runtimeInfo}=require('../../src/browser-mode');
const profiles = require('./profiles.js');
const { accountAllowed } = require('../../src/channel-identity');

let access = null;
function getAccess() {
  if (!access) access = require('../../runtime-access');
  return access;
}

const ACCOUNT_ID_RE = /^[^\s/\\]{1,128}$/;
let getMainWindow = () => null;
const openings = new Map();
const tracked = new Map();
const views = new Map(); // accountId -> { view }
let enabled = () => true;
let manager;
let registered = false;
let lifecycle = 0;
const accountEpochs = new Map();

function mainWindow() {
  const win = getMainWindow();
  return win && !win.isDestroyed() ? win : null;
}

function trustedOnly(event) {
  const win = mainWindow();
  return Boolean(win && event && event.sender === win.webContents && getAccess().trusted(event));
}

function signalAllowed(event, accountId) {
  if (!enabled() || !trustedOnly(event)) return false;
  const acc = getAccess();
  if (!acc.can('account')) return false;
  if (typeof accountId !== 'string' || !ACCOUNT_ID_RE.test(accountId)) return false;
  const identity = acc.current();
  if (!accountAllowed(identity, accountId)) return false;
  if (identity.local) return accountId.startsWith('local:signal-');
  return !identity.accounts || identity.accounts.some(a => a.id === accountId && a.channel === 'signal');
}

function clampBounds(rect) {
  if (!rect || typeof rect !== 'object') return null;
  const x = Math.round(Number(rect.x) || 0);
  const y = Math.round(Number(rect.y) || 0);
  const width = Math.round(Number(rect.width) || 0);
  const height = Math.round(Number(rect.height) || 0);
  if (width < 1 || height < 1) return null;
  return { x, y, width, height };
}

function destroy(accountId) {
  tracked.get(accountId)?.();
  tracked.delete(accountId);
  openings.delete(accountId);
  accountEpochs.set(accountId, (accountEpochs.get(accountId) || 0) + 1);
  const identity = getAccess().current();
  const entry = views.get(accountId);
  if (!entry) {
    if (identity) return signal.closeProfile(profiles.profileForAccount(accountId, identity.scope)).catch(() => {});
    return;
  }
  const win = mainWindow();
  if (win) {
    try { win.contentView.removeChildView(entry.view); } catch { /* 已移除则忽略 */ }
  }
  views.delete(accountId);
  profiles.unbindWebContents(entry.view.webContents);
  try {
    if (!entry.view.webContents.isDestroyed()) entry.view.webContents.close();
  } catch { /* 关闭失败不阻断 */ }
  if (entry.profile) return signal.closeProfile(entry.profile).catch(() => {});
}

function destroyAll() {
  lifecycle++;
  for (const id of Array.from(views.keys())) destroy(id);
  for (const untrack of tracked.values()) untrack();
  tracked.clear();
  openings.clear();
  return signal.closeAllProfiles().catch(() => { console.warn('Signal profile cleanup failed'); });
}

async function createView(accountId) {
  const epoch = accountEpochs.get(accountId) || 0;
  const generation = lifecycle;
  const win = mainWindow();
  if (!win) return { ok: false, error: '主窗口不可用' };

  const existing = views.get(accountId);
  if (existing && !existing.view.webContents.isDestroyed()) {
    return { ok: true, created: false, runtime:runtimeInfo(existing.view) };
  }

  const identity = getAccess().current();
  const revision = getAccess().revision();
  const previous=profiles.profileForAccount(accountId,identity.scope);
  if(identity.local&&app.commandLine?.hasSwitch('isolated-accounts')&&useInstance(app,identity,'signal',accountId,'persist:haituo-'+previous,
    [path.join(app.getPath('userData'),'SignalProfiles',previous)])){
    const {component,accountBrowser}=require('../../src/account-browser');
    const helper=component();
    if(helper)return new Promise(resolve=>{
      let ready=false;
      const view=accountBrowser({win,scope:identity.scope,accountId,channel:'signal',helper,report:type=>{
        if(views.get(accountId)?.view!==view)return;
        if(type==='did-finish-load'){ready=true;resolve({ok:true,created:true,runtime:runtimeInfo(view)});}
        if(type==='did-fail-load'){
          destroy(accountId);
          if(ready&&mainWindow()===win)win.webContents.send('signal:gone',accountId);
        }
      }});
      view.webContents.once('destroyed',()=>resolve({ok:false,error:'独立账号进程已停止'}));
      views.set(accountId,{view});manager?.attach?.('signal',accountId,view);
    });
  }
  const entry = await signal.prepareProfile(identity.scope, accountId);
  if (generation !== lifecycle || epoch !== (accountEpochs.get(accountId) || 0) || getAccess().revision() !== revision || getAccess().current()?.scope !== identity.scope || mainWindow() !== win) {
    await signal.closeProfile(entry.profile, entry);
    return { ok: false, error: '身份或主窗口已变更' };
  }
  try { if (!signal.isMounted()) signal.mount({ profile: 'signal-main' }); }
  catch (error) { await signal.closeProfile(entry.profile); throw error; }
  const profile = entry.profile;
  let view;
  try {
    view = new WebContentsView({ webPreferences: {
      ...signal.rendererPreferences(profile), partition: 'persist:haituo-' + profile
    } });
  } catch (error) {
    await signal.closeProfile(profile, entry);
    throw error;
  }
  const wc = view.webContents;
  // 绑定 webContents -> profile，供 bundle 内 SQL 客户端按 event.sender 路由（P4）
  profiles.bindWebContents(wc, profile);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (event) => event.preventDefault());

  view.setVisible(false);
  win.contentView.addChildView(view);
  views.set(accountId, { view, profile });
  manager?.attach?.('signal',accountId,view);
  const lost = () => {
    if (views.get(accountId)?.view !== view) return;
    destroy(accountId);
    if (mainWindow() === win) win.webContents.send('signal:gone', accountId);
  };
  wc.once('render-process-gone', lost);
  entry.client?.exited?.then(lost);

  try {
    await wc.loadFile(path.join(signal.ROOT, 'background.html'));
    if (getAccess().revision() !== revision || wc.isDestroyed()) return { ok: false, error: '会话已关闭' };
    return { ok: true, created: true, runtime:runtimeInfo(view) };
  } catch {
    if (views.get(accountId)?.view === view) destroy(accountId);
    return { ok: false, error: 'Signal 页面加载失败' };
  }
}

function init(options = {}) {
  if (options.manager) manager = options.manager;
  if (typeof options.enabled === 'function') enabled = options.enabled;
  if (typeof options.getMainWindow === 'function') getMainWindow = options.getMainWindow;

  if (!registered) {
    registered = true;
    app.on('before-quit', destroyAll);
    getAccess().onChange(destroyAll);
  } else {
    return;
  }

  ipcMain.handle('signal:open', async (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    manager?.background('signal', accountId, false);
    if (openings.has(accountId)) return openings.get(accountId);
    if (manager && !tracked.has(accountId)) {
      tracked.set(accountId, manager.track('signal', accountId, () => destroy(accountId)));
    }
    const operation = createView(accountId).catch(() => ({ ok: false, error: 'Signal 初始化失败，请检查系统密钥与数据库运行依赖' }));
    openings.set(accountId, operation);
    try { return await operation; }
    finally {
      if (openings.get(accountId) === operation) {
        openings.delete(accountId);
        if (!views.has(accountId)) {
          tracked.get(accountId)?.();
          tracked.delete(accountId);
        }
      }
    }
  });
  ipcMain.handle('signal:setBounds', (event, accountId, rect) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    const bounds = clampBounds(rect);
    if (bounds) entry.view.setBounds(bounds);
    return { ok: true };
  });
  ipcMain.handle('signal:setVisible', (event, accountId, visible, background) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    if (visible || background) manager?.background('signal', accountId, !visible);
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    if (visible) {
      for (const other of views.values()) {
        if (other !== entry && !other.view.webContents.isDestroyed()) other.view.setVisible(false);
      }
    }
    entry.view.setVisible(Boolean(visible));
    if (visible) entry.view.webContents.send('activate');
    return { ok: true };
  });
  ipcMain.handle('signal:destroyAll', (event) => {
    if (!trustedOnly(event)) return { ok: false, error: '无权限' };
    return destroyAll().then(() => ({ ok: true }));
  });
  ipcMain.handle('signal:refresh', (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: false, error: '会话未启动' };
    entry.view.webContents.reload();
    return { ok: true };
  });
  ipcMain.handle('signal:sleep', (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    destroy(accountId);
    return { ok: true };
  });
}

module.exports = { init, destroyAll };
