'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const asar = require('@electron/asar');
const pkg = require('../package.json');

function verify(archive) {
  const entries = new Set(asar.listPackage(archive).map(name => name.replace(/\\/g, '/').replace(/^\/+/, '')));
  const required = [
    'main.js', 'preload.js', 'message-store.js', 'messages-ipc.js', 'src/message-records.js', 'src/index.html', 'src/channel-identity.js',
    'plugins/whatsapp/translation-cache.js', 'plugins/whatsapp/whatsapp-cache-preload.js',
    'plugins/whatsapp/translation-store.js','plugins/whatsapp/wa-preload.js','plugins/whatsapp/wa-dom-hook.js','plugins/whatsapp/wa-memory.js','plugins/whatsapp/wa-ipc.js',
    'platform-translation.js',
    'plugins/signal/index.js', 'plugins/signal/preload.js', 'plugins/signal/translation-policy.js', 'plugins/signal/profile-runtime.js', 'plugins/signal/sql-client.js', 'plugins/signal/channel.js', 'plugins/signal/profiles.js',
    'plugins/signal/background.html', 'plugins/signal/service.js',
    'plugins/signal/bundles/preload/wrapper.js', 'plugins/signal/bundles/workers/sql.js',
    ...[
      '@signalapp/libsignal-client/dist/index.js',
      '@signalapp/libsignal-client/dist/Minidump.js',
      '@signalapp/ringrtc/dist/index.js', '@signalapp/sqlcipher/dist/index.cjs',
      '@signalapp/windows-ucv/dist/index.js',
      '@indutny/simple-windows-notifications/dist/index.js',
      'google-libphonenumber/dist/libphonenumber.js'
    ].map(name => 'plugins/signal/node_modules/' + name)
  ];
  for (const name of required) assert.ok(entries.has(name), 'Missing packaged resource: ' + name);
  for (const name of entries) {
    assert.ok(!/(^|\/)\.env(?:$|\.)|\.tmp\.js$|(^|\/)\.git(?:\/|$)/.test(name), 'Private/development file packaged: ' + name);
  }
  assert.ok(!entries.has('plugins/signal/bundles/main.js'), 'Former application entrypoint must not be distributed');
  assert.ok(![...entries].some(name=>name.startsWith('supabase/')), 'Backend code/config must not ship in the desktop package');
  const bundled = JSON.parse(asar.extractFile(archive, 'package.json').toString('utf8'));
  assert.equal(bundled.version, pkg.version);
  assert.equal(bundled.name, 'haituo-platform');
  for (const name of [
    'plugins/signal/bundles/workers/sql.js',
    `plugins/signal/node_modules/@signalapp/ringrtc/build/${process.platform}/libringrtc-${process.arch}.node`,
    `plugins/signal/node_modules/@signalapp/sqlcipher/prebuilds/${process.platform}-${process.arch}/@signalapp+sqlcipher.node`,
    `plugins/signal/node_modules/@signalapp/libsignal-client/prebuilds/${process.platform}-${process.arch}/@signalapp+libsignal-client.node`
  ]) {
    assert.ok(asar.statFile(archive, path.normalize(name)).unpacked, 'Native/worker resource must be unpacked: ' + name);
  }
  console.log('PASS package contents: version ' + pkg.version + ', Signal resources and unpacked native files present; environment/git/test files excluded.');
  console.log('This checks archive contents, not native ABI compatibility or real Signal account login.');
}

if (require.main === module) verify(path.resolve(process.argv[2] || 'dist/win-unpacked/resources/app.asar'));
module.exports = { verify };
