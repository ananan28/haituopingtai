'use strict';
const { Worker } = require('node:worker_threads');
const path = require('node:path');
const port = process.parentPort;
if (!port) throw Error('SQL service requires a host');
const worker = new Worker(path.join(__dirname, 'bundles/workers/sql.js'));
worker.on('message', message => {
  if (message.type !== 'log') port.postMessage(message);
});
worker.on('error', () => process.exit(1));
worker.once('exit', code => process.exit(code));
port.on('message', event => worker.postMessage(event.data));
port.on('close', () => process.exit(0));
