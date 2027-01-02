'use strict';
/**
 * signal/channel.js — Signal 渠道内嵌（主进程）。
 *
 * 与 src/webchannels.js（WhatsApp/Telegram 网页版）并列：把 Signal 会话承载进
 * 主窗口内容区。区别在于 Signal 渲染器是本地 background.html（旧海拓源码），
 * 且依赖 signal/index.js 挂载的旧海拓主进程后端（IPC/sql/libsignal/websocket）。
 *
 * 当前阶段（P3/P4 过渡）：
 *  - bundle 后端是单 profile 单例（--caisheng-profile 只读一次），故本模块当前
 *    只承载主账号会话；多账号并发同进程需把 bundle 模块级状态按 profile 化（P4）。
 *  - 渲染器按 signal/index.js#rendererPreferences 的 webPreferences 启动。
 */
const { WebContentsView, ipcMain, app } = require('electron');
const path = require('node:path');
const signal = require('./index.js');
const profiles = require('./profiles.js');
const runtime = require('../src/channel-runtime').shared;
const { accountAllowed } = require('../src/channel-identity');

let access = null;
function getAccess() {
  if (!access) access = require('../runtime-access');
  return access;
}

const ACCOUNT_ID_RE = /^[^\s/\\]{1,128}$/;
let getMainWindow = () => null;
const openings = new Map();
const views = new Map(); // accountId -> { view }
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
  if (!trustedOnly(event)) return false;
  const acc = getAccess();
  if (!acc.can('account')) return false;
  if (typeof accountId !== 'string' || !ACCOUNT_ID_RE.test(accountId)) return false;
  return accountAllowed(acc.current(), accountId);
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
  accountEpochs.set(accountId, (accountEpochs.get(accountId) || 0) + 1);
  const entry = views.get(accountId);
  if (entry) return runtime.release(entry.view.webContents.id, 'account-closed');
  const identity = getAccess().current();
  if (identity) return signal.closeProfile(profiles.profileForAccount(accountId, identity.scope));
  return Promise.resolve();
}

function destroyAll() {
  lifecycle++;
  runtime.cancelGroup('signal');
  for (const id of Array.from(views.keys())) destroy(id);
  openings.clear();
  signal.closeAllProfiles().catch(() => {});
}

async function createView(accountId) {
  const epoch = accountEpochs.get(accountId) || 0;
  const generation = lifecycle;
  const win = mainWindow();
  if (!win) return { ok: false, error: '主窗口不可用' };

  const existing = views.get(accountId);
  if (existing && !existing.view.webContents.isDestroyed()) {
    return { ok: true, created: false };
  }

  const identity = getAccess().current();
  const revision = getAccess().revision();
  const entry = await signal.prepareProfile(identity.scope, accountId);
  if (generation !== lifecycle || epoch !== (accountEpochs.get(accountId) || 0) || getAccess().revision() !== revision || getAccess().current()?.scope !== identity.scope || mainWindow() !== win) {
    await signal.closeProfile(entry.profile);
    return { ok: false, error: '身份或主窗口已变更' };
  }
  try { if (!signal.isMounted()) signal.mount({ profile: 'signal-main' }); }
  catch (error) { await signal.closeProfile(entry.profile); throw error; }
  const profile = entry.profile;
  const view = new WebContentsView({ webPreferences: { ...signal.rendererPreferences(profile), partition: 'persist:haituo-' + profile } });
  const wc = view.webContents;
  // 绑定 webContents -> profile，供 bundle 内 SQL 客户端按 event.sender 路由（P4）
  profiles.bindWebContents(wc, profile);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (event) => event.preventDefault());

  view.setVisible(false);
  win.contentView.addChildView(view);
  const record = { view, profile };
  views.set(accountId, record);
  try {
    runtime.register({ view, window:win, accountId, channel:'signal', scope:identity.scope,
      workerIds:()=>entry.client?.worker?.threadId > 0 ? [entry.client.worker.threadId] : [],
      onRelease(reason){ if(reason==='renderer-gone'){const host=mainWindow();if(host)host.webContents.send('channels:event',{accountId,channel:'signal',type:'crashed'});} profiles.unbindWebContents(wc); if(views.get(accountId)===record)views.delete(accountId); },
      dispose:()=>signal.closeProfile(profile)
    });
  } catch(error) {
    views.delete(accountId); profiles.unbindWebContents(wc);
    if(!wc.isDestroyed())wc.close();
    await signal.closeProfile(profile); throw error;
  }

  try {
    await wc.loadFile(path.join(signal.ROOT, 'background.html'));
    if (getAccess().revision() !== revision || wc.isDestroyed()) return { ok: false, error: '会话已关闭' };
    return { ok: true, created: true };
  } catch {
    destroy(accountId);
    return { ok: false, error: 'Signal 页面加载失败' };
  }
}

function init(options = {}) {
  if (typeof options.getMainWindow === 'function') getMainWindow = options.getMainWindow;

  if (!registered) {
    registered = true;
    getAccess().onChange(destroyAll);
  } else {
    return;
  }

  ipcMain.handle('signal:open', async (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    if (openings.has(accountId)) return openings.get(accountId);
    const operation = runtime.run('signal', accountId, () => createView(accountId), mainWindow()).catch(() => ({ ok: false, error: 'Signal 初始化失败，请检查系统密钥与数据库运行依赖' }));
    openings.set(accountId, operation);
    try { return await operation; }
    finally { if (openings.get(accountId) === operation) openings.delete(accountId); }
  });
  ipcMain.handle('signal:setBounds', (event, accountId, rect) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    const bounds = clampBounds(rect);
    if (bounds) runtime.setBounds(entry.view.webContents.id, bounds);
    return { ok: true };
  });
  ipcMain.handle('signal:setVisible', (event, accountId, visible) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    runtime.setVisible(entry.view.webContents.id, visible);
    if (visible) entry.view.webContents.send('activate');
    return { ok: true };
  });
  ipcMain.handle('signal:destroyAll', (event) => {
    if (!trustedOnly(event)) return { ok: false, error: '无权限' };
    destroyAll();
    return { ok: true };
  });
  ipcMain.handle('signal:refresh', async (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return runtime.run('signal',accountId,()=>createView(accountId),mainWindow()).catch(()=>({ok:false,error:'会话恢复失败'}));
    entry.view.webContents.reload();
    return { ok: true };
  });
  ipcMain.handle('signal:sleep', async (event, accountId) => {
    if (!signalAllowed(event, accountId)) return { ok: false, error: '无权限' };
    await destroy(accountId);
    return { ok: true };
  });
}

module.exports = { init, destroyAll };
