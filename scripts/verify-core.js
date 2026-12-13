'use strict';
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const path = require('node:path');
const archive = path.resolve(process.argv[2] || 'dist/core/win-unpacked/resources/app.asar');
const entries = asar.listPackage(archive).map(f=>f.replace(/\\/g,'/').replace(/^\/+/,''));
assert.ok(entries.includes('main.js') && entries.includes('src/plugin-registry.js'));
const forbidden = /signal|whatsapp|telegram/i;
let count=0;
for (const file of entries) {
  assert.doesNotMatch(file,/^(plugins|assets\/channel-icons)(\/|$)|node_modules\/@signalapp\//i);
  // Dependencies may use generic AbortSignal APIs. Inspect application-owned code separately.
  if(file.startsWith('node_modules/'))continue;
  assert.doesNotMatch(file,forbidden);
  if (!/\.(css|js|html|json|svg|ps1)$/.test(file))continue;
  const body=asar.extractFile(archive,path.normalize(file)).toString('utf8');
  assert.ok(!forbidden.test(body),'Platform reference in '+file);
  count++;
}
console.log('PASS core archive: no plugin tree or provider references in '+count+' host files');
