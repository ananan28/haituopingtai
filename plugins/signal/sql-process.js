'use strict';
const path = require('node:path');
const { utilityProcess } = require('electron');

// One private transport per profile. Database paths and keys never enter argv.
function createSqlProcess() {
  const child = utilityProcess.fork(path.join(__dirname, 'sql-process-entry.js'), [], {
    serviceName: 'Haituo Signal SQL',
    execArgv: []
  });
  let stopped = false;
  let stopping = false;
  const exited = new Promise(resolve => child.once('exit', code => {
    stopped = true;
    resolve(code);
  }));
  return {
    on: child.on.bind(child),
    once: child.once.bind(child),
    postMessage(message) {
      if (stopped || stopping) throw Error('SQL process unavailable');
      child.postMessage(message);
    },
    terminate() {
      if (!stopped && !stopping) {
        stopping = true;
        if (!child.kill() && !child.pid) child.once('spawn', () => {
          if (!stopped) child.kill();
        });
      }
      return exited;
    }
  };
}
module.exports = { createSqlProcess };
