'use strict';
// 海拓持有窗口和授权。每个账号使用独立的内嵌视图、存储分区和数据库服务进程。
const path = require('node:path');

const SIGNAL_ROOT = __dirname;
const NATIVE = path.join(SIGNAL_ROOT, 'node_modules');
const profiles = require('./profiles');
const { ProfileRuntime } = require('./profile-runtime');
let runtime;
function getRuntime() {
  if (!runtime) {
    const { app, safeStorage } = require('electron');
    const { ProfileSqlClient } = require('./sql-client');
    const { createSqlProcess } = require('./sql-process');
    runtime = new ProfileRuntime({
      directory: path.join(app.getPath('userData'), 'SignalProfiles'), safeStorage,
      clientFactory: () => new ProfileSqlClient({ workerFactory: createSqlProcess })
    });
  }
  return runtime;
}
function prepareProfile(scope, accountId) { return getRuntime().open(scope, accountId); }
function closeProfile(profile, expected) {
  // An older asynchronous open may finish after a new generation reused this ID.
  if (!runtime || (expected && runtime.entries.get(profile) !== expected)) return Promise.resolve();
  return runtime.close(profile);
}
function closeAllProfiles() { return runtime ? runtime.closeAll() : Promise.resolve(); }

let loaded = false;

function mount() {
  if (loaded) return false;
  require('./service').mount({ electron: require('electron'), runtime: getRuntime(), profiles, access: require('../../runtime-access') });
  loaded = true;
  return true;
}

function isMounted() {
  return loaded;
}

// Signal 渲染器（background.html）在 WebContentsView 中承载所需的 webPreferences
// （与 bundle 主窗口一致：sandbox:false，contextIsolation:true —— preload 用 contextBridge 暴露 startApp）。
function rendererPreferences(profile) {
  return {
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    webviewTag: true,
    sandbox: false,
    contextIsolation: true,
    spellcheck: true,
    preload: path.join(SIGNAL_ROOT, 'preload.js'),
    additionalArguments: profile && profile !== 'signal-main' ? ['--caisheng-renderer-profile=' + profile] : []
  };
}

module.exports = { mount, isMounted, rendererPreferences, ROOT: SIGNAL_ROOT, NATIVE, prepareProfile, closeProfile, closeAllProfiles };
