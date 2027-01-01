'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture(file) {
  const observers = [];
  const overlays = new Map();
  const visibility = [];
  const api = {
    open: async () => ({ ok: true }), setBounds() {},
    setVisible(id, visible) { visibility.push({ id, visible }); },
    sleep() {}, destroyAll() {}, refresh: async () => ({ ok: true }),
    onEvent: () => () => {}
  };
  function element() {
    const children = new Map();
    return { isConnected: true, hidden: false, textContent: '',
      classList: { add() {}, remove() {} }, addEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      querySelector(selector) {
        if (!children.has(selector)) children.set(selector, element());
        return children.get(selector);
      }
    };
  }
  const body = element();
  const window = {
    haituo: { signal: api, webchannels: api },
    HaituoWebProviders: require('../src/webchannel-providers'),
    HaituoChannelIcons: { html: () => '' }, addEventListener() {}, removeEventListener() {}
  };
  const document = { body, createElement: element,
    getElementById: id => overlays.get(id),
    querySelectorAll: () => [...overlays.values()].filter(el => el.modal)
  };
  class MutationObserver {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target, options) { this.target = target; this.options = options; }
  }
  class ResizeObserver { observe() {} disconnect() {} }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'),
    { window, document, MutationObserver, ResizeObserver });
  const host = file.includes('signal-view') ? window.HaituoSignal : window.HaituoWebChannels;
  const mutate = () => observers.forEach(o => o.callback([]));
  return { host, api, observers, overlays, mutate, visibility,
    async open(id = 'account-one') {
      host.build({ id, name: 'Test', channel: file.includes('signal') ? 'signal' : 'whatsapp' }, () => true, {});
      await Promise.resolve();
    },
    visible: () => visibility.at(-1)?.visible
  };
}

for (const file of ['src/webchannels-view.js', 'src/signal-view.js']) {
  test(file + ': settings hide the embedded surface and closing restores it', async () => {
    const f = fixture(file);
    await f.open();
    assert.equal(f.visible(), true);
    f.overlays.set('sheet-modal', { modal: true, hidden: false });
    f.mutate();
    assert.equal(f.visible(), false);
    f.overlays.get('sheet-modal').hidden = true;
    f.mutate();
    assert.equal(f.visible(), true);
    assert.equal(f.observers.length, 1);
    assert.ok(f.observers[0].options.attributes);
    assert.ok(f.observers[0].options.subtree);
  });
  test(file + ': dynamically inserted lock screen hides the account until unlocked', async () => {
    const f = fixture(file);
    await f.open();
    assert.equal(f.visible(), true);
    f.overlays.set('lock-screen', { hidden: false });
    assert.ok(f.observers[0].options.childList);
    f.mutate();
    assert.equal(f.visible(), false);
    f.overlays.get('lock-screen').hidden = true;
    f.mutate();
    assert.equal(f.visible(), true);
  });
  test(file + ': switching keeps the old account hidden while an overlay is open', async () => {
    const f = fixture(file);
    await f.open();
    f.host.onBeforeRender();
    assert.deepEqual(f.visibility.at(-1), { id: 'account-one', visible: false });
    f.overlays.set('sheet-modal', { modal: true, hidden: false });
    await f.open('account-two');
    assert.equal(f.visible(), false);
    f.overlays.get('sheet-modal').hidden = true;
    f.mutate();
    assert.deepEqual(f.visibility.at(-1), { id: 'account-two', visible: true });
    assert.equal(f.observers.length, 1);
    f.host.onBeforeRender();
    const length = f.visibility.length;
    f.mutate();
    assert.equal(f.visibility.length, length);
  });
}
