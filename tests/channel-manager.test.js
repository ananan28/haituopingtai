'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { channelManager } = require('../src/channel-manager');

function fixture() {
  let now = 0;
  const timers = new Map();
  const closed = [];
  const pool = channelManager({
    now: () => now,
    schedule(fn, delay) { timers.set(fn, now + delay); return fn; },
    cancel(fn) { timers.delete(fn); }
  });
  function tick(minutes) {
    now += minutes * 60000;
    for (const [fn, deadline] of [...timers]) {
      if (deadline <= now) { timers.delete(fn); fn(); }
    }
  }
  const open = (channel, id) => pool.track(channel, id, () => closed.push(id));
  return { pool, open, tick, timers, closed };
}

test('default keeps background channels running and manual release preserves foreground', async () => {
  const { pool, open, tick, closed } = fixture();
  open('signal','one'); open('telegram-k','two'); open('whatsapp','three');
  pool.background('telegram-k','two',true);
  tick(120);
  assert.deepEqual(closed, []);
  assert.deepEqual(await pool.releaseIdle(), { ok: true, released: 1, total: 2, background: 0 });
  assert.deepEqual(closed, ['two']);
});

test('changing the delay respects elapsed background time and refocusing cancels timers', () => {
  const { pool, open, tick, timers, closed } = fixture();
  pool.configure({idleMinutes: 15});
  open('signal','one'); open('signal','two');
  pool.background('signal','one',true);
  pool.background('signal','two',true);
  tick(4);
  pool.background('signal','two',false);
  pool.configure({idleMinutes:5});
  assert.equal(timers.size, 1);
  tick(1);
  assert.deepEqual(closed,['one']);
  assert.equal(timers.size,0);
  tick(120);
  assert.equal(pool.stats().total, 1);
});

test('old callbacks cannot release a new identity reusing an account name', () => {
  const { pool, open, tick, timers, closed } = fixture();
  pool.configure({idleMinutes:5});
  const forget = open('signal','a');
  pool.background('signal','a',true);
  const stale = [...timers.keys()][0];
  forget();
  open('signal','a');
  tick(6); stale(); forget();
  assert.deepEqual(closed, []);
  assert.equal(pool.stats().total,1);
});

test('a web family switch stops all its variants and rejects unsupported channels', () => {
  const { pool, open, closed } = fixture();
  open('telegram-k','k'); open('telegram-a','a'); open('whatsapp-business','w');
  pool.configure({telegramEnabled:false});
  assert.deepEqual(closed,['k','a']);
  assert.throws(() => open('telegram','t'));
  assert.throws(() => open('unknown','u'));
  assert.ok(pool.allows('whatsapp-pure'));
  pool.configure({telegramEnabled:true});
  open('telegram-k','k');
  assert.equal(pool.stats().total,2);
});

test('keep-running cancels scheduled cleanup, even after an invalid timeout', () => {
  const { pool, open, tick, closed } = fixture();
  pool.configure({idleMinutes:5});
  open('signal','s');
  pool.background('signal','s',true);
  pool.configure({idleMinutes:-1});
  tick(10);
  assert.deepEqual(closed,[]);
});

test('only a matching bundled Signal component is eligible to load', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { inspectSignal } = require('../plugins/signal/inspect');
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'host-manifest-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  assert.equal(inspectSignal(path.join(temp,'uninstalled')).status, 'absent');
  const file = path.join(temp, 'channel-manifest.json');
  const meta = { id:'signal', version:'1.0', hostApi:1 };
  const write = data => fs.writeFileSync(file, JSON.stringify(data));
  fs.writeFileSync(path.join(temp,'package.json'), JSON.stringify({version:'1.0'}));
  write(meta);
  assert.equal(inspectSignal(temp).status, 'incompatible');
  fs.mkdirSync(path.join(temp, 'bundles/workers'), { recursive:true });
  for (const name of ['channel.js','index.js','preload.js','background.html','service.js',
      'sql-process.js','sql-process-entry.js','bundles/workers/sql.js']) {
    fs.writeFileSync(path.join(temp,name), 'throw Error("inspection must not execute code")');
  }
  assert.deepEqual(inspectSignal(temp), { status:'compatible',version:'1.0' });
  for (const mismatch of [{ hostApi:2 },{ version:'0.9' },{ id:'other' }]) {
    write({ ...meta,...mismatch });
    assert.equal(inspectSignal(temp).status, 'incompatible');
  }
  fs.writeFileSync(file, '{');
  assert.equal(inspectSignal(temp).status, 'incompatible');
});
