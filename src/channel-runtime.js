'use strict';
const { EventEmitter } = require('node:events');

// One host-owned inventory for every provider. No subprocess launchers or polling loop.
class ChannelRuntime extends EventEmitter {
  constructor({ maxStarting = 2 } = {}) {
    super();
    this.maxStarting = maxStarting;
    this.entries = new Map();
    this.jobs = new Map();
    this.queue = [];
    this.running = 0;
    this.pendingCleanup = new Set();
    this.accepting = true;
    this.app = null;
    this.quitState = 'open';
    this.lastShutdown = null;
  }
  run(group, key, task, window) {
    if (!this.accepting) return Promise.reject(new Error('Channel runtime is closing'));
    const id = JSON.stringify([group, key]);
    if (this.jobs.has(id)) return this.jobs.get(id).promise;
    const job = { id, group, window, task, started: false, cancelled: false };
    job.promise = new Promise((resolve, reject) => { job.resolve = resolve; job.reject = reject; });
    this.jobs.set(id, job);
    this.queue.push(job);
    this.pump();
    return job.promise;
  }
  pump() {
    while (this.running < this.maxStarting && this.queue.length) {
      const job = this.queue.shift();
      if (job.cancelled) continue;
      job.started = true;
      this.running++;
      Promise.resolve().then(() => {
        if (job.cancelled || !this.accepting) throw new Error('Channel initialization cancelled');
        return job.task();
      }).then(job.resolve, job.reject).finally(() => {
        if (this.jobs.get(job.id) === job) this.jobs.delete(job.id);
        this.running--;
        this.pump();
      });
    }
  }
  cancelJobs(predicate) {
    for (const job of this.jobs.values()) {
      if (!predicate(job)) continue;
      job.cancelled = true;
      if (!job.started) {
        this.jobs.delete(job.id);
        job.reject(new Error('Channel initialization cancelled'));
      }
    }
    this.queue = this.queue.filter(job => !job.cancelled);
  }
  cancelGroup(group) { this.cancelJobs(job => job.group === group); }
  register({ view, window, accountId, channel, scope, onRelease, dispose, workerIds }) {
    if (!this.accepting || !window || window.isDestroyed()) throw new Error('Channel host unavailable');
    const wc = view.webContents;
    const id = wc.id;
    if (this.entries.has(id)) throw new Error('Channel renderer already registered');
    const entry = { id, view, window, accountId, channel, scope, onRelease, dispose, workerIds,
      visible: false, requestedVisible: false, hostVisible: window.isVisible?.() !== false, bounds: null, state: 'loading', cleanups: [] };
    const listen = (name, fn) => { wc.on(name, fn); entry.cleanups.push(() => wc.removeListener(name, fn)); };
    this.entries.set(id, entry);
    this.bindDraft?.(entry);
    view.setVisible(false);
    wc.setBackgroundThrottling?.(true);
    listen('did-finish-load', () => { entry.state = 'ready'; });
    listen('did-start-loading', () => { entry.state = 'loading'; });
    listen('render-process-gone', (_event, detail) => {
      // Do not auto-retry sends or recreate accounts after a renderer crash.
      this.emit('channel-gone', { accountId, channel, reason: detail?.reason || 'gone' });
      void this.release(id, 'renderer-gone');
    });
    listen('destroyed', () => { void this.release(id, 'destroyed'); });
    return id;
  }
  setVisible(id, visible) {
    const entry = this.entries.get(id);
    if (!entry || entry.view.webContents.isDestroyed()) return false;
    visible = Boolean(visible);
    if (visible) {
      for (const other of this.entries.values()) {
        if (other.id !== id && other.window === entry.window && other.requestedVisible) this.setVisible(other.id, false);
      }
    }
    entry.requestedVisible = visible;
    return this.applyVisibility(entry);
  }
  applyVisibility(entry) {
    const visible = entry.requestedVisible && entry.hostVisible;
    if (entry.visible !== visible) {
      entry.view.setVisible(visible);
      entry.view.webContents.setBackgroundThrottling?.(!visible);
      entry.visible = visible;
      if(visible)entry.view.webContents.focus?.();
    }
    return true;
  }
  setHostVisible(window, visible) {
    for (const entry of this.entries.values()) {
      if (entry.window !== window) continue;
      entry.hostVisible = Boolean(visible);
      this.applyVisibility(entry);
    }
  }
  setBounds(id, bounds) {
    const entry = this.entries.get(id);
    if (!entry || entry.view.webContents.isDestroyed()) return false;
    if (!entry.bounds || ['x', 'y', 'width', 'height'].some(k => entry.bounds[k] !== bounds[k])) {
      entry.view.setBounds(bounds);
      entry.bounds = { ...bounds };
    }
    return true;
  }
  release(id, reason = 'closed') {
    const entry = this.entries.get(id);
    if (!entry) return Promise.resolve();
    this.entries.delete(id);
    for (const cleanup of entry.cleanups) cleanup();
    const wc = entry.view.webContents;
    let closed = Promise.resolve();
    if (!wc.isDestroyed()) {
      closed = new Promise(resolve => wc.once('destroyed', resolve));
      try { entry.view.setVisible(false); } catch {}
      try { wc.close({ waitForBeforeUnload: false }); } catch { closed = Promise.resolve(); }
    }
    try { if (!entry.window.isDestroyed()) entry.window.contentView.removeChildView(entry.view); } catch {}
    // Revoke sender/profile authority before awaiting worker closure.
    let cleanup;
    try { entry.onRelease?.(reason); cleanup = entry.dispose?.(reason); }
    catch { cleanup = Promise.reject(new Error('Channel cleanup failed')); }
    const operation = Promise.allSettled([closed, cleanup]).then(results => {
      if (results.some(r => r.status === 'rejected')) this.emit('cleanup-failed', { channel: entry.channel, reason });
    });
    this.pendingCleanup.add(operation);
    operation.finally(() => this.pendingCleanup.delete(operation));
    return operation;
  }
  releaseWindow(window) {
    this.cancelJobs(job => job.window === window);
    return Promise.all([...this.entries.values()].filter(e => e.window === window).map(e => this.release(e.id, 'window-closed')));
  }
  async drain() {
    // Jobs may finish while closing and add their own profile cleanup.
    while (this.jobs.size || this.pendingCleanup.size) {
      await Promise.allSettled([...this.jobs.values()].map(j => j.promise).concat([...this.pendingCleanup]));
      await Promise.resolve();
    }
  }
  async shutdown() {
    this.accepting = false;
    this.cancelJobs(() => true);
    await Promise.all([...this.entries.keys()].map(id => this.release(id, 'quit')));
    await this.drain();
  }
  bindApp(app, { flush = () => {}, timeoutMs = 10000, ipcMain, authorized = () => false } = {}) {
    if (this.app) return;
    this.app = app;
    ipcMain?.handle('channels:runtime', event => authorized(event)
      ? {ok:true,...this.snapshot()} : {ok:false,error:'无权限'});
    app.on('before-quit', event => {
      if (this.quitState === 'done') return;
      event.preventDefault();
      if (this.quitState === 'closing') return;
      this.quitState = 'closing';
      let timer;
      const deadline = new Promise(resolve => { timer = setTimeout(() => resolve('timeout'), timeoutMs); });
      Promise.race([this.shutdown().then(() => 'clean'), deadline]).then(status => {
        clearTimeout(timer);
        try { flush(); } catch {}
        this.lastShutdown = status;
        this.quitState = 'done';
        app.quit();
      });
    });
  }
  snapshot() {
    const metrics = this.app?.getAppMetrics?.() || [];
    const channels = [...this.entries.values()].map(entry => ({
      accountId: entry.accountId, channel: entry.channel, state: entry.state, visible: entry.visible,
      pid: entry.view.webContents.isDestroyed() ? 0 : (entry.view.webContents.getOSProcessId?.() || 0),
      workerThreadIds: entry.workerIds?.() || []
    }));
    return { channels, queued: this.queue.length, starting: this.running, disposing: this.pendingCleanup.size,
      accepting: this.accepting, processes: metrics.map(m => ({ pid: m.pid, type: m.type,
        cpuPercent: m.cpu?.percentCPUUsage || 0, workingSetKB: m.memory?.workingSetSize || 0 })) };
  }
}
const shared = new ChannelRuntime();
module.exports = { ChannelRuntime, shared };
