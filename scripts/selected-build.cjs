'use strict';
const fs = require('node:fs');
const path = require('node:path');
const base = require('../package.json').build;
const ids = [...new Set((process.env.HAITUO_PLUGINS||'').split(',').map(s=>s.trim()).filter(Boolean))];
if (!ids.length) throw Error('Set HAITUO_PLUGINS or use dist:core');
for (const id of ids) {
  if (!/^[a-z][a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(__dirname,'..','plugins',id,'plugin.json')))
    throw Error('Unknown plugin: '+id);
}
module.exports = {
  ...base, extends:null,
  files:base.files.flatMap(f=>f==='plugins/**'?ids.map(id=>'plugins/'+id+'/**'):[f]),
  directories:{...base.directories,output:'dist/selected'}
};
