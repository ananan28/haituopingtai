if(process.argv.includes('--haituo-account-browser')){
  require('./src/account-browser-child');
  return;
}
const { app, BrowserWindow, safeStorage } = require('electron');
const path = require('path');
const pkg = require('./package.json');
const auth = require('./auth');
const { registerIpc } = require('./ipc');
const screenshot = require('./screenshot');
const access = require('./runtime-access');
const appSettings = require('./app-settings');
const webchannels = require('./src/webchannels');
const { optionalChannel } = require('./src/optional-channel');
const manager = require('./src/channel-manager').channelManager();
const registry = require('./src/plugin-registry');
const adapters = new Map(registry.active.filter(p=>p.kind==='native').map(p=>[p.id,optionalChannel({
  manager, installed:true, load:()=>require(path.join(registry.root,p.id,'channel.js')), getMainWindow:()=>mainWin
})]));
const status = id => adapters.get(id)?.status() || (manager.allows(id)?'ready':'disabled');
function closeChannels(){ for(const adapter of adapters.values()) adapter.close(); webchannels.destroyAll(); }
const messages = require('./messages-ipc');

// 品牌唯一来源：package.json 的 productName
const BRAND_NAME = pkg.productName || pkg.name;
const BRAND_VERSION = pkg.version;

app.setName(BRAND_NAME);
let mainWin = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 640,
    title: BRAND_NAME,
    frame: false,
    backgroundColor: appSettings.windowBackground(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [
        '--haituo-offline=' + (pkg.offlineChat===true||(process.defaultApp&&require('./src/offline-chat').engineDirectory())?'1':'0'),
        '--haituo-local-start=' + (pkg.localStart===true?'1':'0'),
        '--haituo-brand=' + encodeURIComponent(BRAND_NAME),
        '--haituo-version=' + encodeURIComponent(BRAND_VERSION)
      ]
    }
  });

  mainWin = win;
  win.on('hide',()=>webchannels.flush());
  win.on('close', (event) => {
    if (appSettings.shouldMinimizeToTray()) { event.preventDefault(); win.hide(); }
  });
  win.on('closed', () => {
    if (mainWin !== win) return;
    mainWin = null;
    access.bindWindow(null);
    closeChannels();
  });
  win.webContents.on('render-process-gone', () => {
    if (mainWin === win) { closeChannels(); }
  });
  access.bindWindow(win.webContents);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  return win;
}

app.whenReady().then(() => {
  require('electron').ipcMain.on('plugins:list',(event)=>{
    event.returnValue = mainWin && event.sender===mainWin.webContents && event.senderFrame===event.sender.mainFrame
      ? registry.plugins.map(p=>({...p,state:p.kind==='catalog'?'catalog':status(p.id)})) : [];
  });
  appSettings.init({ getMainWindow: () => mainWin, createWindow, brand: BRAND_NAME, adapters, manager, status });
  auth.init(path.join(app.getPath('userData'), 'session.json'), safeStorage);
  registerIpc({ manager, status });
  messages.init({ app, ipcMain: require('electron').ipcMain, access });
  console.log('[' + BRAND_NAME + '] Supabase 已配置:', auth.isConfigured(), '| 会话文件:', path.join(app.getPath('userData'), 'session.json'));

  // 认证状态变化（登录 / 退出 / token 失效）转发给渲染层
  auth.onAuthStateChange((event, email) => {
    if (access.isDemo()) return;
    if (event === 'SIGNED_OUT') access.invalidate();
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('auth:state', { event, email });
  });

  createWindow();
  screenshot.init({ getMainWindow: () => mainWin });
  webchannels.init({ manager, getMainWindow: () => mainWin });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform === 'darwin') return;
  if (!appSettings.shouldMinimizeToTray()) app.quit();
});
let quitting = false;
let drained = false;
app.on('before-quit', event => {
  webchannels.flush();
  if (drained) return;
  event.preventDefault();
  if (quitting) return;
  quitting = true;
  for(const adapter of adapters.values()) adapter.setEnabled(false);
  Promise.all([...adapters.values()].map(a=>a.drained())).finally(() => {
    drained = true;
    app.quit();
  });
});
