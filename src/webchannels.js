// 每渠道账号一个 WebContentsView + 独立 persist session 分区，登录态互不串。
// 本模块只在主进程被 main.js 引入；纯函数（channelUrl / partitionFor / siteAllowed）无 electron 依赖，便于单测。
const { WebContentsView, ipcMain, app } = require('electron');
const { storageToken, accountAllowed } = require('./channel-identity');
const {isLoginRoute}=require('./login-route');
const {web,local} = require('./plugin-registry');
const {useInstance,runtimeInfo}=require('./browser-mode');
const extensions = new Set([...web.values()].map(p=>p.extension).filter(Boolean));
function flush(){ for(const ext of extensions) ext.flush?.(); }

// 延迟引入 runtime-access：本文件顶层保持无副作用，避免单测时加载 auth/dotenv。
let access = null;
function getAccess() {
  if (!access) access = require('../runtime-access');
  return access;
}

// 渠道 → 官方网页版地址（白名单，渲染层不可传任意 URL）。
const CHANNEL_URLS = Object.freeze(Object.fromEntries([...web].map(([key,p])=>[key,p.url])));

// 账号 ID 允许 scope 前缀；仅排除路径分隔符与空白，防分区名注入。
const ACCOUNT_ID_RE = /^[^\s/\\]{1,128}$/;

function channelUrl(channel) {
  return web.get(channel)?.url || null;
}

// Persist sessions by verified identity + channel + exact account ID.
function partitionFor(accountId, scope, channel) {
  return 'persist:haituo-web-' + storageToken(scope, channel, accountId);
}

// Top-level web navigation is limited to exact origins declared by the plugin.
function siteAllowed(channel, hostname) {
  return web.get(channel)?.hosts.includes(hostname) === true;
}

let getMainWindow = () => null;
const views = new Map(); // accountId -> { view, channel, url }
const senders = new Map(); // webContents.id -> verified port binding
let manager;
let registered = false;

function mainWindow() {
  const win = getMainWindow();
  return win && !win.isDestroyed() ? win : null;
}

function trustedOnly(event) {
  const win = mainWindow();
  return Boolean(win && event && event.sender === win.webContents && getAccess().trusted(event));
}

function webAllowed(event, accountId) {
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

function notify(accountId, type, detail) {
  const win = mainWindow();
  if (win) win.webContents.send('webchannels:event', { accountId, type, detail });
}

function destroy(accountId) {
  const entry = views.get(accountId);
  if (!entry) return;
  web.get(entry.channel)?.extension?.flush?.();
  const win = mainWindow();
  if (win) {
    try { win.contentView.removeChildView(entry.view); } catch { /* 已移除则忽略 */ }
  }
  try {
    if (!entry.view.webContents.isDestroyed()) entry.view.webContents.close();
  } catch { /* 关闭失败不阻断 */ }
  entry.untrack?.();
  views.delete(accountId);
  senders.delete(entry.senderId);
}

function destroyAll() {
  for (const id of Array.from(views.keys())) destroy(id);
}

function incomingPrefs(value) {
  return {auto:value?.platformAuto===true,direct:value?.direct!==false,group:value?.group!==false,back:value?.back!==false,mode:value?.mode === 'translation' ? 'translation' : 'both',
    lang:require('./chat-language').languages.has(value?.lang) ? value.lang : 'zh-CN'};
}
function updateIncoming(entry, prefs) {
  if (!web.get(entry.channel)?.extension) return;
  entry.incoming = incomingPrefs(prefs);
  entry.view.webContents.send('translation:incoming', entry.incoming);
}
function createView(accountId, channel, prefs) {
  if (manager && !manager.allows(channel)) return { ok: false, error: '渠道已关闭' };
  const identity = getAccess().current();
  if (identity?.local && !local.some(a=>a.id===accountId && a.channel===channel)) return { ok:false, error:'本机账号渠道不匹配' };
  const accounts=identity?.accounts;
  if(accounts && !accounts.some(a=>a.id===accountId && a.channel===channel)) return {ok:false,error:'账号渠道不匹配'};
  const url = channelUrl(channel);
  if (!url) return { ok: false, error: '不支持的渠道' };
  const win = mainWindow();
  if (!win) return { ok: false, error: '主窗口不可用' };

  const existing = views.get(accountId);
  if (existing && !existing.view.webContents.isDestroyed()) {
    if (existing.channel !== channel) return { ok: false, error: '账号渠道不匹配' };
    updateIncoming(existing, prefs);
    manager?.background(channel, accountId, false);
    return { ok: true, url, created: false, runtime:runtimeInfo(existing.view), host:existing.host, failed:!!existing.failed };
  }

  if(existing)destroy(accountId);
  if(useInstance(app,identity,channel,accountId,partitionFor(accountId,identity.scope,channel))){
    const helper=require('./account-browser').component();
    const entry={channel,url,accountId,scope:identity.scope,incoming:incomingPrefs(prefs)};
    const report=(type,detail)=>{
      if(views.get(accountId)!==entry)return;
      if(type==='page-response')entry.host=detail?.host;
      if(type==='did-fail-load')entry.failed=true;
      if(type==='did-finish-load')entry.failed=false;
      notify(accountId,type,detail);
    };
    const view=require('./account-browser').accountBrowser({win,scope:identity.scope,accountId,channel,helper,report});
    entry.view=view;
    entry.untrack=manager?.track(channel,accountId,()=>{if(views.get(accountId)===entry)destroy(accountId);});
    manager?.attach?.(channel,accountId,view);
    views.set(accountId,entry);
    return {ok:true,url,created:true,runtime:runtimeInfo(view)};
  }
  const ext=web.get(channel)?.extension;
  const view = new WebContentsView({
    webPreferences: {
      partition: partitionFor(accountId, getAccess().current().scope, channel),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      ...(ext?.preload ? { preload: ext.preload,sandbox:false } : {})
    }
  });

  const wc = view.webContents;
  const report = (type,detail) => {
    if (views.get(accountId)?.view === view) notify(accountId,type,detail);
  };
  wc.setWindowOpenHandler(() => {
    report('navigation-blocked');
    return {action:'deny'};
  });
  function guard(event, navUrl, _inPlace, mainFrame) {
    if (mainFrame===false || event.isMainFrame===false) return;
    try {
      const nav=new URL(event.url || navUrl);
      if (nav.protocol==='https:' && !nav.port && !nav.username && !nav.password && siteAllowed(channel,nav.hostname)) return;
    } catch { /* deny malformed destinations */ }
    event.preventDefault();
    report('navigation-blocked');
  }
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
  // Preserve the actual browser and runtime versions. HTTP tokens are ASCII.
  const ua=wc.getUserAgent();
  if(/[^\x20-\x7e]/.test(ua))wc.setUserAgent(ua.replace(/[^\x20-\x7e]+/g,'Haituo'));
  wc.on('render-process-gone',()=>{
    if(views.get(accountId)!==entry)return;
    entry.failed=true;
    report('did-fail-load',{code:-1,desc:'此账号进程已停止，点击刷新重新加载'});
  });
  wc.on('did-navigate',(_event,_url,code)=>{
    try { entry.host = new URL(_url).hostname; } catch { entry.host=''; }
    entry.failed = code >= 400;
    if(entry.failed) report('did-fail-load',{code,desc:'HTTP '+code});
    else report('page-response',{host:entry.host});
  });
  wc.on('did-finish-load',()=>{if (!entry.failed) report('did-finish-load',{login:isLoginRoute(wc.getURL())});});
  wc.on('did-fail-load', (_e, code, desc, _url, isMainFrame) => {
    if (isMainFrame && code!==-3) {
      entry.failed=true;
      report('did-fail-load',{code,desc});
    }
  });

  view.setVisible(false);
  win.contentView.addChildView(view);
  const entry={view,channel,url,accountId,incoming:incomingPrefs(prefs),scope:getAccess().current().scope};
  entry.untrack = manager?.track(channel, accountId, () => {
    if (views.get(accountId) === entry) destroy(accountId);
  });
  manager?.attach?.(channel,accountId,view);
  entry.senderId = wc.id;
  views.set(accountId,entry);senders.set(entry.senderId,entry);
  wc.on('destroyed',()=>senders.delete(entry.senderId));
  wc.on('did-start-navigation',()=>{ext?.flush?.();});
  (async()=>{
    await ext?.install?.(wc);
    if(wc.isDestroyed()||views.get(accountId)!==entry||getAccess().current()?.scope!==entry.scope)return;
    await wc.loadURL(url);
  })().catch(error=>{
    if(error?.code==='ERR_ABORTED' || entry.failed) return;
    entry.failed=true;
    report('did-fail-load',{code:-1,desc:'站点加载失败，请检查网络或登录限制'});
  });

  return { ok: true, url, created: true, runtime:runtimeInfo(view) };
}

function init(options = {}) {
  if (options.manager) manager = options.manager;
  if (typeof options.getMainWindow === 'function') getMainWindow = options.getMainWindow;

  if (!registered) {
    registered = true;
    app.on('before-quit', destroyAll);
    getAccess().onChange(destroyAll);
    for(const extension of extensions) extension.register({app,ipcMain,access:getAccess(),resolve(event){
      const entry=senders.get(event?.sender?.id);if(!entry)return null;
      const wc=entry.view.webContents;
      if(wc.isDestroyed()||event.sender!==wc||!event.senderFrame||event.senderFrame!==wc.mainFrame)return null;
      try{return web.get(entry.channel)?.extension===extension && new URL(event.senderFrame.url).origin===new URL(entry.url).origin?entry:null;}catch{return null;}
    }});
  } else {
    return;
  }

  ipcMain.handle('webchannels:incoming', (event, accountId, prefs) => {
    if (!webAllowed(event, accountId)) return {ok:false};
    const entry = views.get(accountId);
    if (entry && !entry.view.webContents.isDestroyed()) updateIncoming(entry, prefs);
    return {ok:true};
  });
  ipcMain.handle('webchannels:open', (event, accountId, channel, prefs) => {
    if (!webAllowed(event, accountId)) return { ok: false, error: '无权限' };
    return createView(accountId, channel, prefs);
  });
  ipcMain.handle('webchannels:setBounds', (event, accountId, rect) => {
    if (!webAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    const bounds = clampBounds(rect);
    if (bounds) entry.view.setBounds(bounds);
    return { ok: true };
  });
  ipcMain.handle('webchannels:setVisible', (event, accountId, visible, background) => {
    if (!webAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if (!entry || entry.view.webContents.isDestroyed()) return { ok: true };
    if (visible || background) manager?.background(entry.channel, accountId, !visible);
    entry.view.setVisible(Boolean(visible));
    return { ok: true };
  });
  ipcMain.handle('webchannels:sleep', (event, accountId) => {
    if (!webAllowed(event, accountId)) return { ok: false, error: '无权限' };
    destroy(accountId);
    return { ok: true };
  });
  ipcMain.handle('webchannels:refresh', (event, accountId, home) => {
    if (!webAllowed(event, accountId)) return { ok: false, error: '无权限' };
    const entry = views.get(accountId);
    if(!entry)return {ok:false,error:'请重新打开账号'};
    if(entry.view.webContents.isDestroyed())return createView(accountId,entry.channel,entry.incoming);
    if(home==='login'){
      const login=web.get(entry.channel)?.loginUrl;
      if(!login)return {ok:false,error:'此平台请在官方入口登录'};
      entry.failed=false;
      entry.view.webContents.loadURL(login).catch(()=>{});
    }else if(entry.failed || home===true) {
      entry.failed=false;
      entry.view.webContents.loadURL(entry.url).catch(()=>{});
    } else entry.view.webContents.reload();
    return { ok: true };
  });
  ipcMain.handle('webchannels:destroyAll', (event) => {
    if (!trustedOnly(event)) return { ok: false, error: '无权限' };
    destroyAll();
    return { ok: true };
  });
}

module.exports = { flush, init, channelUrl, partitionFor, siteAllowed, CHANNEL_URLS, destroyAll };
