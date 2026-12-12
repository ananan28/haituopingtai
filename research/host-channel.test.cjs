// Run with node --test research/host-channel.test.cjs. No Electron or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

// Research only. Apply two substitutions in memory, never edit main.js.
// Fail on source drift instead of testing a stale copy of the entry point.
function proposedEntry() {
  const load = "const signalChannel = require('./signal/channel');";
  const init = 'signalChannel.init({ getMainWindow: () => mainWin });';
  for (const line of [load, init]) assert.equal(source.split(line).length, 2);
  return source.replace(load, '').replace(init, `
    host.track((async () => {
    if (host.enabled('signal')) {
      try {
        const channel = require('./signal/channel');
        await channel.init({ getMainWindow: () => mainWin });
        host.report('signal', 'ready');
      } catch {
        host.report('signal', 'unavailable');
      }
    } else host.report('signal', 'disabled');
    })());
  `);
}

async function simulate(code, mode) {
  const events = [];
  let startup, channelTask;
  const app = Object.assign(new EventEmitter(), {
    setName() {}, getPath: () => root,
    whenReady: () => ({ then(fn) { startup = Promise.resolve().then(fn); } })
  });
  class BrowserWindow extends EventEmitter {
    constructor() {
      super();
      this.webContents = { setWindowOpenHandler() {}, on() {} };
    }
    loadFile(file) { events.push(path.basename(file)); }
  }
  const modules = {
    electron: { app, BrowserWindow }, path, './package.json': { productName: 'Haituo' },
    './auth': { init() {}, isConfigured: () => false, onAuthStateChange() {} },
    './ipc': { registerIpc() {} }, './screenshot': { init() {} },
    './runtime-access': { bindWindow() {} },
    './app-settings': { init() {}, windowBackground() {} },
    './src/webchannels': { init() { events.push('web'); } },
    './messages-ipc': { init() {} }, './src/translation-store': { init() {} }
  };
  const host = {
    track(task) { channelTask = task; },
    enabled: () => mode !== 'disabled',
    report: (name, state) => events.push(name + ':' + state)
  };
  function load(id) {
    if (id === './signal/channel') {
      events.push('load');
      if (mode === 'missing') throw Error('missing adapter');
      return { init({ getMainWindow }) {
        assert.ok(getMainWindow() instanceof BrowserWindow);
        if (mode === 'pending') return new Promise(() => {});
        if (mode === 'broken') throw Error('init failed');
        if (mode === 'rejected') return Promise.reject(Error('init rejected'));
        events.push('init');
      } };
    }
    if (!Object.hasOwn(modules, id)) throw Error('Unexpected import ' + id);
    return modules[id];
  }
  try {
    vm.runInNewContext(code, { require: load, host, __dirname: root, console: { log() {} } });
    await startup;
    if (mode !== 'pending') await channelTask;
  } catch (err) {
    return { events, error: err.message };
  }
  return { events, activation: app.listenerCount('activate') };
}

test('baseline: missing adapter blocks window creation', async () => {
  assert.deepEqual(await simulate(source, 'missing'), { events: ['load'], error: 'missing adapter' });
});
test('baseline: init failure interrupts startup after web channels', async () => {
  assert.deepEqual(await simulate(source, 'broken'), {
    events: ['load','index.html','web'], error: 'init failed'
  });
});
for (const [mode, expected] of Object.entries({
  disabled: ['signal:disabled'],
  missing: ['load','signal:unavailable'],
  broken: ['load','signal:unavailable'],
  rejected: ['load','signal:unavailable'],
  pending: ['load'],
  healthy: ['load','init','signal:ready']
})) {
  test('prototype: host startup completes with Signal ' + mode, async () => {
    assert.deepEqual(await simulate(proposedEntry(), mode), {
      events: ['index.html','web', ...expected], activation: 1
    });
  });
}
