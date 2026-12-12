'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { optionalChannel } = require('../src/optional-channel');

test('absent and disabled adapters are not imported', () => {
  for (const installed of [false, true]) {
    let count = 0;
    const channel = optionalChannel({ installed, load() { count++; } });
    channel.setEnabled(!installed);
    assert.equal(channel.enabled(), false);
    assert.equal(count, 0);
  }
});
test('import and partial registration failures are confined to the adapter', async () => {
  for (const missing of [true, false]) {
    let calls = 0;
    const channel = optionalChannel({ installed: true, load() {
      calls++;
      if (missing) throw Error('missing');
      return { init() { throw Error('partial'); }, destroyAll() {} };
    } });
    assert.equal(channel.setEnabled(true), 'failed');
    channel.setEnabled(true);
    assert.equal(calls, 1);
    assert.equal(channel.enabled(), false);
    await channel.drained();
  }
});
test('disable revokes access before teardown and supports re-enable without duplicate IPC', async () => {
  let init = 0, released = false, permitted, finish;
  const channel = optionalChannel({ installed: true, load: () => ({
    init({enabled}) { init++; permitted = enabled; },
    destroyAll() {
      released = !permitted();
      return new Promise(resolve => { finish = resolve; });
    }
  }) });
  channel.setEnabled(true);
  assert.ok(permitted());
  channel.setEnabled(false);
  assert.ok(released);
  let done = false;
  const closing = channel.drained().then(() => { done = true; });
  await Promise.resolve();
  assert.equal(done, false);
  finish();
  await closing;
  channel.setEnabled(true);
  assert.equal(init, 1);
  assert.ok(permitted());
});
test('core allowlist contains host code and excludes Signal runtime and native libraries', () => {
  const cfg = require('../scripts/core-build.cjs');
  assert.ok(cfg.files.includes('main.js') && cfg.files.includes('src/**'));
  assert.equal(cfg.files.some(f => f.startsWith('signal/')), false);
  assert.deepEqual(cfg.asarUnpack, []);
});
