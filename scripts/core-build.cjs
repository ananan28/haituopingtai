'use strict';
const base = require('../package.json').build;

// Replace the allowlist rather than merging Signal back into it.
module.exports = {
  ...base,
  extends: null,
  files: base.files.filter(file => !file.includes('signal/')),
  asarUnpack: [],
  directories: { ...base.directories, output: 'dist/core' },
  win: { ...base.win, artifactName: 'Haituo-Core-${version}-${arch}.${ext}' },
  mac: { ...base.mac, artifactName: 'Haituo-Core-${version}-${arch}.${ext}' }
};
