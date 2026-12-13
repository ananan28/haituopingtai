'use strict';
const fs = require('node:fs');
const path = require('node:path');

// This is a compatibility check on the application bundle, not a signature check.
// Never take an entry point or a filesystem path from a channel manifest.
function inspectSignal(directory) {
  if (!fs.existsSync(directory)) return { status: 'absent' };
  try {
    const read = file => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    const manifest = read('channel-manifest.json');
    if (manifest.id !== 'signal' || manifest.hostApi !== 1 ||
        typeof manifest.version !== 'string' || !manifest.version ||
        manifest.version !== read('package.json').version) return { status: 'incompatible' };
    for (const file of ['channel.js', 'index.js', 'background.html', 'preload.js',
      'service.js', 'sql-process-entry.js', 'sql-process.js', 'bundles/workers/sql.js']) {
      if (!fs.statSync(path.join(directory, file)).isFile()) return { status: 'incompatible' };
    }
    return { status: 'compatible', version: manifest.version };
  } catch {
    return { status: 'incompatible' };
  }
}
module.exports = { inspectSignal, inspect:inspectSignal };
