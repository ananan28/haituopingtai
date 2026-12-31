'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const asar = require('@electron/asar');
const pkg = require('../package.json');

function verify(archive) {
  const entries = new Set(asar.listPackage(archive).map(name => name.replace(/\\/g, '/').replace(/^\/+/, '')));
  const required = [
    'main.js', 'preload.js', 'message-store.js', 'messages-ipc.js', 'src/message-records.js', 'src/index.html', 'src/channel-identity.js',
    'src/translation-cache.js', 'src/whatsapp-cache-preload.js',
    'src/channel-runtime.js','src/translation-store.js','src/wa-preload.js','src/wa-dom-hook.js','src/wa-memory.js','src/wa-ipc.js',
    'platform-translation.js',
    'signal/index.js', 'signal/preload.js', 'signal/translation-policy.js', 'signal/profile-runtime.js', 'signal/sql-client.js', 'signal/channel.js', 'signal/profiles.js',
    'signal/background.html', 'signal/service.js',
    'signal/bundles/preload/wrapper.js', 'signal/bundles/workers/sql.js',
    ...[
      '@signalapp/libsignal-client/dist/index.js',
      '@signalapp/libsignal-client/dist/Minidump.js',
      '@signalapp/ringrtc/dist/index.js', '@signalapp/sqlcipher/dist/index.cjs',
      '@signalapp/windows-ucv/dist/index.js',
      '@indutny/simple-windows-notifications/dist/index.js',
      'google-libphonenumber/dist/libphonenumber.js'
    ].map(name => 'signal/node_modules/' + name)
  ];
  for (const name of required) assert.ok(entries.has(name), 'Missing packaged resource: ' + name);
  for (const name of entries) {
    assert.ok(!/(^|\/)\.env(?:$|\.)|\.tmp\.js$|(^|\/)\.git(?:\/|$)/.test(name), 'Private/development file packaged: ' + name);
  }
  assert.ok(!entries.has('signal/bundles/main.js'), 'Former application entrypoint must not be distributed');
  assert.ok(![...entries].some(name=>name.startsWith('supabase/')), 'Backend code/config must not ship in the desktop package');
  const bundled = JSON.parse(asar.extractFile(archive, 'package.json').toString('utf8'));
  assert.equal(bundled.version, pkg.version);
  assert.equal(bundled.name, 'haituo-platform');
  for (const name of [
    'signal/bundles/workers/sql.js',
    `signal/node_modules/@signalapp/ringrtc/build/${process.platform}/libringrtc-${process.arch}.node`,
    `signal/node_modules/@signalapp/sqlcipher/prebuilds/${process.platform}-${process.arch}/@signalapp+sqlcipher.node`,
    `signal/node_modules/@signalapp/libsignal-client/prebuilds/${process.platform}-${process.arch}/@signalapp+libsignal-client.node`
  ]) {
    assert.ok(asar.statFile(archive, path.normalize(name)).unpacked, 'Native/worker resource must be unpacked: ' + name);
  }
  console.log('PASS package contents: version ' + pkg.version + ', Signal resources and unpacked native files present; environment/git/test files excluded.');
  console.log('This checks archive contents, not native ABI compatibility or real Signal account login.');
}

if (require.main === module) verify(path.resolve(process.argv[2] || 'dist/win-unpacked/resources/app.asar'));
module.exports = { verify };
