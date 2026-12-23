'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { storageToken, accountAllowed } = require('../src/channel-identity');
const profiles = require('../plugins/signal/profiles');

test('storage identities distinguish punctuation, user scope, channel and delimiter boundaries', () => {
  const identities = [
    ['server:a', 'signal', 'a:b'], ['server:a', 'signal', 'a-b'],
    ['server:b', 'signal', 'a:b'], ['server:a', 'whatsapp', 'a:b'],
    ['a:b', 'c', 'd'], ['a', 'b:c', 'd']
  ];
  assert.equal(new Set(identities.map(x => storageToken(...x))).size, identities.length);
  assert.equal(storageToken(...identities[0]), storageToken(...identities[0]));
  for (const invalid of [undefined, '', 4, {}, 'x'.repeat(513)]) {
    assert.throws(() => storageToken(invalid, 'signal', 'a'));
  }
});

test('authorization requires an exact server account ID; demo and suffix aliases denied', () => {
  const identity = { demo: false, accountIds: ['tenant:a'] };
  assert.ok(accountAllowed(identity, 'tenant:a'));
  for (const id of ['a', 'other:tenant:a', 'tenant:b', '../a', 'a/b', null]) {
    assert.equal(accountAllowed(identity, id), false);
  }
  assert.equal(accountAllowed({ ...identity, demo: true }, 'tenant:a'), false);
  assert.equal(accountAllowed(null, 'tenant:a'), false);
});

test('Signal profile IDs are stable, scoped, bounded and cannot escape storage root', () => {
  const id = profiles.profileForAccount('a:b', 'server:user');
  assert.match(id, /^signal-[a-f0-9]{48}$/);
  assert.equal(id, profiles.profileForAccount('a:b', 'server:user'));
  assert.notEqual(id, profiles.profileForAccount('a-b', 'server:user'));
  assert.notEqual(id, profiles.profileForAccount('a:b', 'server:other'));
  assert.equal(profiles.userDataForProfile(id, '/data'), path.join('/data', 'Haituo', 'SignalProfiles', id));
  for (const value of ['../escape', 'signal-../../escape', '', null]) {
    assert.throws(() => profiles.userDataForProfile(value, '/data'));
  }
});

test('Signal sender mappings disappear when a view is destroyed', () => {
  const wc = Object.assign(new EventEmitter(), { id: 55, isDestroyed: () => false });
  profiles.bindWebContents(wc, 'signal-test');
  assert.equal(profiles.profileForWebContents(wc), 'signal-test');
  wc.emit('destroyed');
  assert.equal(profiles.profileForWebContents(wc), null);
});

test('retirement follows the detached sender object, never a numeric ID', () => {
  const make = () => Object.assign(new EventEmitter(), { id: 77, isDestroyed: () => false });
  const old = make(), fresh = make();
  profiles.bindWebContents(old, 'signal-A');
  profiles.unbindWebContents(old);
  profiles.bindWebContents(fresh, 'signal-B');
  assert.equal(profiles.wasRetired(old), true);
  assert.equal(profiles.wasRetired(fresh), false);
  old.emit('destroyed');
  assert.equal(profiles.profileForWebContents(fresh), 'signal-B');
  assert.equal(profiles.profileForWebContents(old), null);
});

function fixture(file) {
  const handlers = new Map();
  const app = new EventEmitter();
  let identity = { scope: 'server:one', demo: false, accountIds: ['a:b'] };
  let onChange;
  let resolveTranslation;
  const access = { trusted: () => true, can: () => true, current: () => identity, revision: () => identity?.scope, onChange: fn => { onChange = fn; } };
  const created = [];
  class View {
    constructor(options) {
      this.options = options;
      this.visible = false;
      let closed = false;
      const wc = new EventEmitter();
      Object.assign(wc, {
        id: created.length + 1, isDestroyed: () => closed,
        close: () => { closed = true; wc.emit('destroyed'); },
        setWindowOpenHandler(fn) {this.popup=fn;}, getUserAgent(){return '海拓商业版/1 Electron/44';}, setUserAgent(value) {this.ua=value;}, send() {},
        loadURL: async () => {}, loadFile: async () => {}, reload: () => { this.reloads = (this.reloads || 0) + 1; }
      });
      this.webContents = wc;
      created.push(this);
    }
    setVisible(value) { this.visible = value; }
    setBounds(value) { this.bounds = value; }
  }
  const wc = { send() {} };
  const children = new Set();
  const win = { isDestroyed: () => false, webContents: wc,
    contentView: { addChildView: v => children.add(v), removeChildView: v => children.delete(v) } };
  const module = { exports: {} };
  const signal = { ROOT: '/signal', mount() {}, isMounted: () => true, rendererPreferences: () => ({}),
    prepareProfile: async (scope, id) => ({ profile: profiles.profileForAccount(id, scope) }),
    closeProfile: async () => {}, closeAllProfiles: async () => {} };
  const context = { module, exports: module.exports, __dirname: path.dirname(path.join(__dirname, '..', file)), URL, console,
    require(name) {
      if (name === 'electron') return { WebContentsView: View, ipcMain: { handle: (id, fn) => {
        assert.equal(handlers.has(id), false, 'duplicate IPC handler'); handlers.set(id, fn);
      } }, app };
      if (name.endsWith('/runtime-access')) return access;
      if (name.endsWith('channel-identity')) return { storageToken, accountAllowed };
      if (name === './index.js') return signal;
      if (name === './browser-mode' || name === '../../src/browser-mode') return require('../src/browser-mode');
      if (name === './profiles.js') return profiles;
      if (name === 'node:path') return path;
      if (name === './login-route')return require('../src/login-route');
      if (name === './chat-language')return require('../src/chat-language');
      if (name === './plugin-registry') {
        const registry=require('../src/plugin-registry');
        const extension={preload:require.resolve('../plugins/whatsapp/wa-preload'), register(options){resolveTranslation=options.resolve;}};
        return {...registry, web:new Map([...registry.web].map(([key,p])=>[key,{...p,extension:p.extension && extension}]))};
      }
      throw Error('Unexpected dependency: ' + name);
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
  const api = module.exports;
  api.init({ getMainWindow: () => win });
  api.init({ getMainWindow: () => win }); // Reinitialization must not register duplicate IPC handlers.
  const prefix = file.startsWith('plugins/signal/') ? 'signal' : 'webchannels';
  return { api, created, children, handlers, event: { sender: wc },
    resolveTranslation: event => resolveTranslation(event),
    call: (method, ...args) => handlers.get(prefix + ':' + method)({ sender: wc }, ...args),
    switchIdentity: value => { identity = value; onChange(); }, app };
}

for (const file of ['src/webchannels.js', 'plugins/signal/channel.js']) {
  test(file + ': demo and suffix account IDs cannot create network views', async () => {
    const f = fixture(file);
    assert.equal(((await f.call('open', 'b', 'whatsapp'))).ok, false);
    f.switchIdentity({ scope: 'demo:owner', demo: true, accountIds: ['a:b'] });
    assert.equal((await f.call('open', 'a:b', 'whatsapp')).ok, false);
    assert.equal(f.created.length, 0);
  });
  test(file + ': identity switch closes all active and hidden views', async () => {
    const f = fixture(file);
    assert.equal((await f.call('open', 'a:b', 'whatsapp')).ok, true);
    f.call('setVisible', 'a:b', true);
    assert.equal(f.created[0].visible, true);
    f.switchIdentity({ scope: 'server:two', demo: false, accountIds: ['a:b'] });
    assert.equal(f.created[0].webContents.isDestroyed(), true);
    assert.equal(f.children.size, 0);
    assert.equal((await f.call('open', 'a:b', 'whatsapp')).ok, true);
    if (file.startsWith('src/')) assert.notEqual(f.created[0].options.webPreferences.partition, f.created[1].options.webPreferences.partition);
    f.call('destroyAll');
    assert.equal(f.created[1].webContents.isDestroyed(), true);
  });
  test(file + ': refresh reloads the existing renderer and sleep releases it', async () => {
    const f = fixture(file);
    await f.call('open', 'a:b', 'whatsapp');
    f.call('refresh', 'a:b');
    assert.equal(f.created.length, 1);
    assert.equal(f.created[0].reloads, 1);
    f.call('sleep', 'a:b');
    assert.equal(f.created[0].webContents.isDestroyed(), true);
    if (file.startsWith('plugins/signal/')) assert.equal(profiles.profileForWebContents(f.created[0].webContents), null);
  });
}

test('web channel cannot silently reuse a view from a different provider', async () => {
  const f = fixture('src/webchannels.js');
  assert.equal((await f.call('open', 'a:b', 'whatsapp')).ok, true);
  assert.equal((await f.call('open', 'a:b', 'telegram-a')).ok, false);
  assert.equal(f.created.length, 1);
});

test('WhatsApp cache resolves only the registered view main frame at the exact HTTPS origin', async () => {
  const f = fixture('src/webchannels.js');
  await f.call('open', 'a:b', 'whatsapp');
  const wc = f.created[0].webContents;
  assert.equal(f.created[0].options.webPreferences.sandbox, false);
  assert.match(f.created[0].options.webPreferences.preload, /wa-preload\.js$/);
  wc.mainFrame = { url: 'https://web.whatsapp.com/' };
  assert.equal(f.resolveTranslation({ sender: wc, senderFrame: wc.mainFrame }).accountId, 'a:b');
  assert.equal(f.resolveTranslation({ sender: wc, senderFrame: { url: wc.mainFrame.url } }), null);
  assert.equal(f.resolveTranslation({ sender: {}, senderFrame: wc.mainFrame }), null);
  for (const url of ['http://web.whatsapp.com/','https://web.whatsapp.com.evil.test/','https://whatsapp.com/','file:///test']) {
    wc.mainFrame.url = url;
    assert.equal(f.resolveTranslation({ sender: wc, senderFrame: wc.mainFrame }), null);
  }
  wc.mainFrame.url = 'https://web.whatsapp.com/';
  f.call('sleep', 'a:b');
  assert.equal(f.resolveTranslation({ sender: wc, senderFrame: wc.mainFrame }), null);
});

test('web previews use sandboxed profiles and exact HTTPS origins for redirects and navigation',async()=>{
  const plugins=require('../src/plugin-registry').active.filter(p=>p.preview);
  assert.ok(plugins.length>=24);
  const partitions=new Set();
  for(const p of plugins){
    const f=fixture('src/webchannels.js');
    assert.equal((await f.call('open','a:b',p.id)).ok,true);
    const {webContents:wc,options:{webPreferences:prefs}}=f.created[0];
    assert.ok(prefs.sandbox && prefs.contextIsolation && prefs.webSecurity);
    assert.ok(!prefs.nodeIntegration && !prefs.preload);
    assert.equal(wc.ua,'Haituo/1 Electron/44');
    assert.equal(wc.popup().action,'deny');
    partitions.add(prefs.partition);
    for(const name of ['will-navigate','will-redirect']){
      const allowed=url=>{
        let prevented=false;
        wc.emit(name,{preventDefault(){prevented=true;}},url,false,true);
        return !prevented;
      };
      assert.ok(allowed(p.urls[p.id]));
      for(const host of p.hosts)assert.ok(allowed('https://'+host+'/'));
      for(const url of ['http://'+p.hosts[0],'https://'+p.hosts[0]+'.invalid/','https://'+p.hosts[0]+':8443/','https://user@'+p.hosts[0]+'/','file:///local','data:text/plain,test'])assert.equal(allowed(url),false);
    }
  }
  assert.equal(partitions.size,plugins.length);
});
