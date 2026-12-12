'use strict';

// Only the main process supplies the loader. No module paths from IPC.
function optionalChannel({ installed, load, getMainWindow, manager }) {
  let adapter;
  let state = installed ? 'disabled' : 'absent';
  const enabled = () => state === 'ready';
  let draining = Promise.resolve();
  function close() {
    try {
      const closing = adapter?.destroyAll();
      draining = Promise.all([draining, closing]).then(() => {}, () => { state = 'failed'; });
    } catch { state = 'failed'; }
    return draining;
  }
  function setEnabled(value) {
    if (state === 'absent' || state === 'failed') return state;
    if (!value) {
      state = 'disabled'; // refuse new requests before closing in-flight views
      close();
    } else if (!enabled()) {
      try {
        if (!adapter) {
          adapter = load();
          // Current adapters register IPC synchronously, before the first window loads.
          adapter.init({ getMainWindow, enabled, manager });
        }
        state = 'ready';
      } catch {
        state = 'failed'; // never repeat partial IPC registration
        close();
      }
    }
    return state;
  }
  return { setEnabled, close, drained: () => draining, enabled, status: () => state };
}
module.exports = { optionalChannel };
