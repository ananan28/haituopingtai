'use strict';

// Host owns the list. The renderer cannot register code or supply module paths.
const { groups } = require('./plugin-registry');

function channelManager({ now = Date.now, schedule = setTimeout, cancel = clearTimeout } = {}) {
  const records = new Map();
  const targets = new Map();
  function attach(channel,id,view) {
    if (!allows(channel)) return;
    const target={view,channel};
    targets.set(id,target);
    view.webContents.once('destroyed',()=>{ if(targets.get(id)===target)targets.delete(id); });
  }
  function currentView(id) {
    const target=targets.get(id);
    if(target && allows(target.channel) && records.has(key(target.channel,id)))return target;
  }
  let idleMs = 0;
  const permitted = new Set(groups.values());
  const allows = channel => permitted.has(groups.get(channel));
  const key = (channel, id) => groups.get(channel) + ':' + id;

  function remove(record) {
    if (records.get(record.key) !== record) return;
    records.delete(record.key);
    if (record.timer != null) cancel(record.timer);
  }
  async function release(record) {
    if (records.get(record.key) !== record) return;
    remove(record);
    await record.close();
  }
  function arm(r) {
    if (r.timer != null) cancel(r.timer);
    r.timer = null;
    if (!idleMs || r.since == null) return;
    const delay = Math.max(0, r.since + idleMs - now());
    r.timer = schedule(() => {
      if (records.get(r.key) !== r || r.since == null || !idleMs) return;
      if (now() < r.since + idleMs) return arm(r);
      release(r).catch(() => console.warn('Channel cleanup failed'));
    }, delay);
    r.timer?.unref?.();
  }
  function track(channel, id, close) {
    if (!allows(channel)) throw Error('Channel disabled');
    const k = key(channel, id);
    const old = records.get(k);
    if (old) remove(old);
    const r = { key: k, channel, since: null, close };
    records.set(k, r);
    return () => remove(r);
  }
  function background(channel, id, value) {
    const r = records.get(key(channel, id));
    if (!r || (r.since != null) === value) return;
    r.since = value ? now() : null;
    arm(r);
  }
  function configure(settings) {
    const minutes = settings.idleMinutes;
    idleMs = [5, 15, 30, 60].includes(minutes) ? minutes * 60000 : 0;
    for (const name of new Set(groups.values())) {
      if (settings[name + 'Enabled'] === false) permitted.delete(name);
      else permitted.add(name);
    }
    for (const r of records.values()) {
      if (!allows(r.channel)) release(r).catch(() => console.warn('Channel cleanup failed'));
      else arm(r);
    }
  }
  function stats() {
    return { total: records.size, background: [...records.values()].filter(r => r.since != null).length };
  }
  async function releaseIdle() {
    const targets = [...records.values()].filter(r => r.since != null);
    const results = await Promise.allSettled(targets.map(release));
    return { ok: results.every(r => r.status === 'fulfilled'), released: results.filter(r => r.status === 'fulfilled').length, ...stats() };
  }
  return { attach, currentView, allows, configure, track, background, stats, releaseIdle };
}
module.exports = { channelManager };
